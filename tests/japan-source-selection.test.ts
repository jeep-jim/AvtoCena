import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {buildJapanPowerCandidatePlan,resolveJapanSourceSelection,resolveJapanLocalSourceSelection,japanSourceSelectionSql,type AjesSourceSelection} from '../apps/web/lib/catalog/japan-source-selection';
import {japanSourceHeavyCandidateSql} from '../apps/web/lib/catalog/japan-source-selection-sql';
import {ajesQuery,ajesLot,ajesSourceCacheSql} from '../apps/web/lib/catalog/ajes-query';
import {heavyVehicleFamilies,heavyVehicleSqlExclusion} from '../apps/web/lib/catalog/heavy-vehicle-families';
import {japanHeavyVehicleSqlExclusion} from '../apps/web/lib/catalog/japan-vehicle-policy';
import type {CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';

/** Local scalar contract only: keep the actual SQL predicates/LIKE/IN and
 * translate fixed UTF8 casts and ASCII byte literals. SQLite's length counts
 * characters, so explicit scalar adapters provide byte/codepoint lengths and
 * case-sensitive REPLACE including NUL. This is not an AJ compatibility test. */
const sqliteSelectionSql=(sql:string)=>sql
 .replace(/cast\((id|model_name) as char character set utf8mb4\)/g,'cast($1 as text)')
 .replace(/,0x([0-7][0-9a-f]),''\)/g,",cast(x'$1' as text),'')")
 .replace(/\bpw\s*(>=|<=|>|<)\s*(\d+(?:\.\d+)?)/g,'cast(pw as real)$1$2');
// SQLite LIKE stops at NUL. This scalar wildcard model keeps NUL as a character
// for the generated, unescaped pattern grammar; it never replaces a predicate
// with a regex and makes no claim about AJ execution or collation.
const scalarText=(value:any)=>value instanceof Uint8Array?Buffer.from(value).toString('utf8'):String(value);
function scalarLike(pattern:any,value:any,caseSensitive=false):number|null {
 if(pattern===null||value===null)return null;
 const fold=(text:string)=>[...text].map(character=>!caseSensitive&&character>='A'&&character<='Z'
  ?String.fromCharCode(character.charCodeAt(0)+32):character);
 const mask=fold(scalarText(pattern)),input=fold(scalarText(value));
 assert(!mask.includes('\\'),'the emitted pattern grammar has no escape sequences');
 let position=0,part=0,star=-1,retry=0;
 while(position<input.length){
  if(part<mask.length&&(mask[part]==='_'||mask[part]!=='%'&&mask[part]===input[position])){position++;part++;}
  else if(mask[part]==='%'){star=part++;retry=position;}
  else if(star>=0){part=star+1;position=++retry;}
  else return 0;
 }
 while(mask[part]==='%')part++;
 return Number(part===mask.length);
}
function selectionDatabase(caseSensitiveLike=false){
 const db=new DatabaseSync(':memory:');
 db.function('length',(value:any)=>value===null?null:Buffer.byteLength(String(value),'utf8'));
 db.function('char_length',(value:any)=>value===null?null:[...String(value)].length);
 db.function('replace',(value:any,from:any,to:any)=>value===null||from===null||to===null?null
  :String(from)===''?String(value):String(value).split(String(from)).join(String(to)));
 db.function('like',(pattern:any,value:any)=>scalarLike(pattern,value,caseSensitiveLike));
 return db;
}

const editorial={revision:'e1',entries:{}};
const index={version:1,digest:'d1',manifestDigest:'m1',createdAt:'2026-11-28T00:00:00Z',models:{
 'audi:a4':[
  {make:'Audi',model:'A4',year:2020,values:{powerHp:150}},
  {make:'Audi',model:'A4',year:2021,values:{powerHp:200}},
  {make:'Audi',model:'A4',year:2020,values:{powerKw:110}},
 ],
 '@astra-power30:audi:a4':[{year:0,values:{power30MinKw:100}}],
}} as unknown as CalculationIndex;

test('REGEXP-free selection retains separate model manual and owner candidate branches',async t=>{
 const base={from:1,to:160,models:[],ids:[],ownerModels:[],modelTokens:[],ownerStepwgn:false};
 const branches:Array<[string,NonNullable<AjesSourceSelection['power']>]>= [
  ['models',{...base,modelTokens:[{token:'fit',years:[2023]}]}],
  ['manual',{...base,ids:['1']}],
  ['owner',{...base,ownerStepwgn:true}],
 ];
 for(const [name,power] of branches)await t.test(name,()=>{
  const selection={version:1 as const,power};
  const sql=japanSourceSelectionSql(selection,'k');
  assert.doesNotMatch(sql,/\bregexp\b/i,'the internal candidate must not require server REGEXP');
  assert.match(sql,/cast\((?:id|model_name) as char character set utf8mb4\)/);
  assert.equal(japanSourceSelectionSql(selection,'u'),'(1=1)');
 });
});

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
 assert(sql.includes("cast(id as char character set utf8mb4) in ('saved-1')"),'canonical manual IDs retain exact membership');
 assert(sql.includes("like '_%'"),'the complete noncanonical ID residue remains a candidate');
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
 assert(sql.includes("cast(id as char character set utf8mb4) in ('saved-1')"));
 assert(sql.includes("model_name like '%A 4%'"),'the model cohort remains selective alongside the manual exception');
 const modelOnly=japanSourceSelectionSql({...result.selection!,body:{...result.selection!.body!,ids:[]}});
 assert(modelOnly.includes("model_name like '%A 4%'"));assert(!modelOnly.includes('body_type'));
 const noIndex=resolveJapanSourceSelection({body:{...body,models:[],unresolved:['body_source_schema_unobserved','body_encyclopedia_unavailable']},sourceModels:[],directoryComplete:false});
 assert.equal(noIndex.complete,false);assert(noIndex.selection);
 const noIndexSql=japanSourceSelectionSql(noIndex.selection);
 assert(noIndexSql.includes("cast(id as char character set utf8mb4) in ('saved-1')"));
 assert.doesNotMatch(noIndexSql,/model_name|regexp/);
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
 assert(manual.includes("cast(id as char character set utf8mb4) in ('manual-body','manual-power')"));
 assert(manual.includes("cast(id as char character set utf8mb4) in ('manual-body')"));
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
 assert(unknownBody.startsWith('((1=1) and ('));
 assert(unknownBody.includes("cast(id as char character set utf8mb4) in ('body-only')"));
 assert.doesNotMatch(unknownBody,/regexp/);
 assert.doesNotMatch(unknownBody,/\bpw\b/);
});

test('exact-family source exclusion covers the complete existing make/model roster without suffix guesses',t=>{
 const db=selectionDatabase();t.after(()=>db.close());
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
 const db=selectionDatabase();t.after(()=>db.close());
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

test('selection heavy scope stays distinct while local drive uses the ordinary source query',()=>{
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
 assert.equal(ajesQuery({table:'stats',drive:'awd'}).sql,ajesQuery({table:'stats'}).sql);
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
 const db=selectionDatabase();t.after(()=>db.close());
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
 const db=selectionDatabase();t.after(()=>db.close());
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
  assert.doesNotMatch(sql,/1=1|\bregexp\b|\b(?:trim|upper)\(/i);
 }
 const db=selectionDatabase();t.after(()=>db.close());
 db.exec('create table stats(id text,year integer,auction_type integer,status text,finish integer,marka_name text,model_name text,auction_date text,pw text,mileage integer)');
 const insert=db.prepare("insert into stats values(?,?,2,'Sold',1000000,'TOYOTA',?,'2026-11-28','400',1000)");
 modelTokens.forEach((row,i)=>insert.run('cohort-'+i,row.years[0],row.token.toUpperCase().split('').join(' ')));
 insert.run('unrelated-K-S',2023,'K SUV S');
 const predicate=sqliteSelectionSql(where(emitted[0]));
 const actual=db.prepare('select id from stats where '+predicate+' order by id').all().map(row=>row.id);
 assert.deepEqual(actual,modelTokens.map((_,i)=>'cohort-'+i).sort());
});

test('canonical compiler uses complete positive patterns only after exact normalization exceeds the budget',t=>{
 const modelTokens=Array.from({length:40},(_,i)=>({token:'model'+String(i).padStart(2,'0')+'longvariant',years:[2023]}));
 const selection={version:1 as const,power:{to:160,models:[],modelTokens,ids:[],ownerModels:[],ownerStepwgn:false}};
 const exact=japanSourceSelectionSql(selection,'k');
 assert(exact.includes('replace('));assert(exact.includes(" in ('model00longvariant'"));assert.doesNotMatch(exact,/regexp/);
 const exactBytes=new URLSearchParams({sql:exact}).toString().length-4;
 const compact=japanSourceSelectionSql(selection,'k',exactBytes-1);
 assert(compact.includes('lower(cast(model_name as char character set utf8mb4)) like'));
 assert.doesNotMatch(compact,/regexp|replace\(/,'the complete set uses a cheaper positive pattern stage');
 assert.doesNotMatch(compact,/1=1/);assert(new URLSearchParams({sql:compact}).toString().length-4<exactBytes);
 const db=selectionDatabase();t.after(()=>db.close());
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

test('broad SQL LIKE cohorts preserve subsequences through branches, terminals and ASCII case modes',t=>{
 const sets=[['ab','ac'],['a','ab','ac','bx','by'],['abx','acy'],['aaab','aba','abc','bac'],['1a','1b','a1','b1']];
 const alphabet=['a','b','c','x','1','-'],words=[''];let layer=[''];
 for(let length=1;length<=5;length++){layer=layer.flatMap(prefix=>alphabet.map(character=>prefix+character));words.push(...layer);}
 const contains=(word:string,token:string)=>{let next=0;for(const character of word.toLowerCase())if(character===token[next])next++;return next===token.length;};
 const all=[...new Set(words.flatMap(word=>[word,word.toUpperCase()]))].sort();
 for(const caseSensitive of [false,true]){
  const db=selectionDatabase(caseSensitive);t.after(()=>db.close());
  db.exec('create table stats(model_name text,year integer,pw text)');
  const insert=db.prepare("insert into stats values(?,2023,'400')");for(const word of all)insert.run(word);
  for(const tokens of sets){
   const selection={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:tokens.map(token=>({token,years:[2023]}))}};
   const exact=japanSourceSelectionSql(selection,'k'),budget=new URLSearchParams({sql:exact}).toString().length-5;
   const compact=japanSourceSelectionSql(selection,'k',budget);
   assert.doesNotMatch(compact,/regexp|replace\(/);assert(compact.includes(' like '));
   assert(new URLSearchParams({sql:compact}).toString().length-4<=budget);
   const actual=db.prepare('select model_name from stats where '+sqliteSelectionSql(compact)+' order by model_name').all().map(row=>row.model_name);
   assert.deepEqual(actual,all.filter(word=>tokens.some(token=>contains(word,token))),JSON.stringify({tokens,caseSensitive}));
  }
 }
 // An early B whose X tail fails must not hide the later successful C/Y path.
 const branching={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:['abx','acy'].map(token=>({token,years:[2023]}))}};
 const exact=japanSourceSelectionSql(branching,'k'),sql=japanSourceSelectionSql(branching,'k',new URLSearchParams({sql:exact}).toString().length-5);
 const db=selectionDatabase();t.after(()=>db.close());
 const matcher=db.prepare("select count(*) as matched from (select ? as model_name,2023 as year,'400' as pw) where "+sqliteSelectionSql(sql));
 assert.equal(matcher.get('abcy')!.matched,1);assert.equal(matcher.get('ABACY')!.matched,1);assert.equal(matcher.get('abc')!.matched,0);
});

test('broad SQL matching keeps real normalization preimages and rejects repeated characters missing a required suffix',t=>{
 const selection={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:[{token:'aaaaaaaaaab',years:[2023]}]}};
 // Keep the existing fixture budget; it must still preserve the whole token,
 // including mandatory B, rather than silently selecting an A-only prefix.
 const budget=498;
 const sql=japanSourceSelectionSql(selection,'k',budget);
 assert.doesNotMatch(sql,/regexp/);assert(sql.includes("'%a%a%a%a%a%a%a%a%a%a%b%'"));
 assert(new URLSearchParams({sql}).toString().length-4<=budget);
 for(const caseSensitive of [false,true]){
  const db=selectionDatabase(caseSensitive);t.after(()=>db.close());
  const matcher=db.prepare("select count(*) as matched from (select ? as model_name,2023 as year,'400' as pw) where "+sqliteSelectionSql(sql));
  for(const length of [20,40,80,10000]){
   assert.equal(matcher.get('A'.repeat(length))!.matched,0);
   assert.equal(matcher.get('A'.repeat(length)+'B')!.matched,1);
  }
  for(const value of ['&irrelevant;','Ａ','A\n'.repeat(10)+'B','A\0'.repeat(10)+'B'])assert.equal(matcher.get(value)!.matched,1,'normalization preimage '+value);
  assert.equal(matcher.get('unrelated\nname')!.matched,0,'an unrelated ASCII control no longer bypasses the actual token');
 }
 for(const [token,value] of [['akb','AKB'],['asb','AſB']]){
  const unicode={...selection,power:{...selection.power,modelTokens:[{token,years:[2023]}]}};
  const exact=japanSourceSelectionSql(unicode,'k'),compact=japanSourceSelectionSql(unicode,'k',new URLSearchParams({sql:exact}).toString().length-5);
  const db=selectionDatabase();t.after(()=>db.close());
  const matcher=db.prepare("select count(*) as matched from (select ? as model_name,2023 as year,'400' as pw) where "+sqliteSelectionSql(compact));
  assert.equal(matcher.get(value)!.matched,1,'original non-ASCII remains visible before LOWER');
 }
 assert.throws(()=>japanSourceSelectionSql(selection,'k',200),/ajes_source_selection_too_large/,
  'a larger safe expression retains the fixed budget and explicit fallback, never an unrestricted query');
});

test('exact normalized token sets preserve terminals and reject extra ASCII letters',t=>{
 const selection={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:['a','ab','ac','bx','by'].map(token=>({token,years:[2023]}))}};
 const sql=japanSourceSelectionSql(selection,'k');assert(sql.includes('replace('));assert.doesNotMatch(sql,/regexp/);
 const db=selectionDatabase();t.after(()=>db.close());
 const matcher=db.prepare("select count(*) as matched from (select ? as model_name,2023 as year,'400' as pw) where "+sqliteSelectionSql(sql));
 for(const value of ['a','AB','A-C','B X','b_y'])assert.equal(matcher.get(value)!.matched,1,value);
 for(const value of ['b','abc','abx','byx','FIESTA'])assert.equal(matcher.get(value)!.matched,0,value);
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

for(const caseSensitive of [false,true])test(`explicit text scalar candidates preserve binary numeric Unicode and null inputs /LIKE-sensitive=${caseSensitive}`,t=>{
 // Real SQLite TEXT conversion and explicit scalar semantics cover these
 // synthetic inputs. They do not identify AJ column types or certify its SQL.
 const db=selectionDatabase(caseSensitive);t.after(()=>db.close());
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
 assert.doesNotMatch(known,/regexp/);
 const actual=db.prepare('select label from stats where '+sqliteSelectionSql(known)+' order by label').all().map(row=>row.label);
 assert.deepEqual(actual,rows.slice(0,10).map(row=>row[0]).sort());
 assert.deepEqual({...db.prepare("select length(cast(null as text)) as bytes,char_length(cast(null as text)) as characters,replace(null,'a','') as replaced,null like '_%' as matched").get()},
  {bytes:null,characters:null,replaced:null,matched:null});
 const unknown=japanSourceSelectionSql(selection,'u');
 assert.equal(unknown,'(1=1)','unknown traversal retains all raw candidates for the actual local classifier');
 assert.equal(db.prepare('select count(*) as total from stats where '+unknown).get()!.total,rows.length);
});

test('all scalar expression bytes are charged before mode selection and shared by LIST COUNT page and sort',()=>{
 const selection={version:1 as const,power:{to:160,models:[],ids:['manual'],ownerModels:[],modelTokens:[],ownerStepwgn:false}};
 const sql=japanSourceSelectionSql(selection,'k'),operand='cast(id as char character set utf8mb4)';
 assert(sql.includes(operand));assert(sql.includes('replace('));assert(sql.includes('char_length('));assert.doesNotMatch(sql,/regexp/);
 const wireBytes=new URLSearchParams({sql}).toString().length-4;
 const withoutTextTypes=sql.replaceAll(operand,'id');
 assert(wireBytes>new URLSearchParams({sql:withoutTextTypes}).toString().length-4);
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
  assert(value.includes('cast(id as char character set utf8mb4)'));assert(value.includes('cast(model_name as char character set utf8mb4)'));
  assert(value.includes('length('));assert(value.includes('char_length('));
  assert.doesNotMatch(value,/\bregexp\b|\bcast\(pw\b|char\s*\(|[\x00-\x1f]/i);
 }
});

test('scalar LIKE adapter preserves NULL NUL percent underscore and explicit ASCII case policy',()=>{
 for(const [pattern,value,insensitive,sensitive] of [
  ['%', '',1,1],['_','',0,0],['_','\0',1,1],['a%4','A\0-4',1,0],
  ['A_4','A'+String.fromCharCode(0)+'4',1,1],['A_4','A４',0,0],['%a%b%','AB',1,0],['%a%b%','AC',0,0],
 ] as Array<[string,string,number,number]>){
  assert.equal(scalarLike(pattern,value),insensitive);assert.equal(scalarLike(pattern,value,true),sensitive);
 }
 assert.equal(scalarLike(null,'x'),null);assert.equal(scalarLike('%',null),null);
});

test('exact scalar models and ID residues cover every ASCII byte without canonical substring broadening',t=>{
 const db=selectionDatabase(true);t.after(()=>db.close());
 const modelSelection={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:[{token:'fit',years:[2023]}]}};
 const exact=japanSourceSelectionSql(modelSelection,'k');assert(exact.includes('replace('));
 const compact=japanSourceSelectionSql(modelSelection,'k',new URLSearchParams({sql:exact}).toString().length-5);
 assert.doesNotMatch(compact,/replace\(/);assert(compact.includes("'%f%i%t%'"));
 const match=(sql:string)=>db.prepare("select count(*) as matched from (select ? as id,? as model_name,2023 as year,'400' as pw) where "+sqliteSelectionSql(sql));
 const exactModel=match(exact),broadModel=match(compact);
 const idSelection={version:1 as const,body:{models:[],ids:['1'],pickupCandidates:false}};
 const manual=match(japanSourceSelectionSql(idSelection));
 for(let code=0;code<128;code++){
  const character=String.fromCharCode(code),letterOrDigit=/[A-Za-z0-9]/.test(character),canonicalId=/[A-Za-z0-9_-]/.test(character);
  assert.equal(exactModel.get('unrelated','F'+character+'IT')!.matched,Number(!letterOrDigit),'exact ASCII model byte '+code);
  assert.equal(broadModel.get('unrelated','F'+character+'IT')!.matched,1,'subsequence covers the full normalization preimage '+code);
  assert.equal(manual.get('1'+character,'unrelated')!.matched,Number(!canonicalId),'full ID residue byte '+code);
 }
 for(const value of ['FIT','F I T','ＦＩＴ','F&#73;T'])assert.equal(exactModel.get('unrelated',value)!.matched,1,value);
 for(const value of ['FIESTA','FITT','F1IT'])assert.equal(exactModel.get('unrelated',value)!.matched,0,value);
 for(const value of ['1',' 1 ','１','&#49;','1.0','1e+2','\t1\n'])assert.equal(manual.get(value,'unrelated')!.matched,1,value);
 for(const value of ['123','x1','1x','11','unrelated-K','unrelated-s',''])assert.equal(manual.get(value,'unrelated')!.matched,0,value);
 assert.equal(manual.get(null,'unrelated')!.matched,0);assert.equal(exactModel.get('unrelated',null)!.matched,0);
});

test('CASE exact mode preserves disjoint overlapping and inactive annual token arms before union-year fallback',t=>{
 const db=selectionDatabase();t.after(()=>db.close());
 const modelTokens=[{token:'fit',years:[2020,2022]},{token:'cr',years:[2021,2022]},{token:'東京',years:[2024]}];
 const selection={version:1 as const,body:{models:[],ids:[],modelTokens,pickupCandidates:false}};
 const sql=japanSourceSelectionSql(selection);assert(sql.includes('case when'));assert.doesNotMatch(sql,/regexp/);
 const match=(candidate:string)=>db.prepare('select count(*) as matched from (select ? as model_name,? as year) where '+sqliteSelectionSql(candidate));
 const exact=match(sql);
 for(const [model,year,expected] of [
  ['FIT',2020,1],['FIT',2021,0],['FIT',2022,1],['CR',2020,0],['CR',2021,1],['CR',2022,1],
  ['FIESTA',2020,0],['CROWN',2021,0],['FIT',2024,0],['東京',2024,1],['東京',2023,0],
  [null,2020,0],['FIT',null,0],['FIT',2019,0],['unrelated',null,0],
 ] as Array<[string|null,number|null,number]>)assert.equal(exact.get(model,year)!.matched,expected,JSON.stringify({model,year}));
 const union=japanSourceSelectionSql(selection,undefined,new URLSearchParams({sql}).toString().length-5);
 assert(!union.includes('case when'));assert(union.includes('replace('),'a cheaper exact token set is tried before subsequences');
 const widened=match(union);
 assert.equal(widened.get('FIT',2021)!.matched,1,'only the separately selected next mode broadens the annual correspondence');
 assert.equal(widened.get('FIESTA',2021)!.matched,0,'union years retain exact ASCII token membership');
});

test('identical power and body clauses share the exact budget without weakening residual or NULL conditions',t=>{
 const db=selectionDatabase();t.after(()=>db.close());
 db.exec('create table stats(label text,id text,model_name text,year integer,pw text,body_type text)');
 const rows=[
  ['model','model','F I T',2023,'400',null],['wrong-year','wrong-year','FIT',2022,'400',null],
  ['bad-name','bad-name','FIESTA',2023,'400','SUV'],['wire-body','wire-body','FIESTA',2023,'120','SUV'],
  ['manual','1',null,null,null,null],['nulls',null,null,null,null,null],['unknown-body','unknown-body','FIESTA',2023,null,'SUV'],
 ] as const;
 const insert=db.prepare('insert into stats values(?,?,?,?,?,?)');for(const row of rows)insert.run(...row);
 const modelTokens=[{token:'fit',years:[2023]}];
 for(const sourceBody of [false,true]){
  const selection={version:1 as const,power:{to:160,models:[],ids:['1'],ownerModels:[],modelTokens,ownerStepwgn:false},
   body:{models:[],ids:['1'],modelTokens,pickupCandidates:false,...(sourceBody?{sourceBody:{field:'BODY_TYPE' as const,labels:['SUV']}}:{})}};
  const candidate=japanSourceSelectionSql(selection,'k');
  const full=ajesQuery({table:'stats',powerTo:160,sourceSelection:selection,sourcePhase:'k'}).sql;
  assert(full.includes(candidate),'the actual LIST reserve retains the exact factored mode');
  assert(new URLSearchParams({sql:full}).toString().length<=6000);
  assert.equal((candidate.match(/cast\(id as char character set utf8mb4\) in/g)||[]).length,1,'multiple shared clauses are not emitted twice');
  assert(!candidate.includes("like '%f%i%t%'"),'a duplicate exact clause must not force a wider subsequence');
  const actual=db.prepare('select label from stats where '+sqliteSelectionSql(candidate)+' order by label').all().map(row=>row.label);
  assert.deepEqual(actual,sourceBody?['manual','model','wire-body']:['manual','model']);
  if(!sourceBody)assert.doesNotMatch(candidate,/\bpw\b/,'an empty body residual absorbs the redundant power branch');
  const unknown=japanSourceSelectionSql(selection,'u');assert(unknown.startsWith('((1=1) and '));
  const unknownRows=db.prepare('select label from stats where '+sqliteSelectionSql(unknown)+' order by label').all().map(row=>row.label);
  assert.deepEqual(unknownRows,sourceBody?['bad-name','manual','model','unknown-body','wire-body']:['manual','model']);
 }
});
