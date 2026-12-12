import test from 'node:test';import assert from 'node:assert/strict';
import {compileModelFacts,checksum,type CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';
import {enrichJapanDrive,explicitJapanDrive,validateJapanDriveSelection,resolveJapanDrive,JAPAN_DRIVE_TEXT_LIMIT} from '../apps/web/lib/catalog/japan-drive';
import {ajesQuery} from '../apps/web/lib/catalog/ajes-query';
function index(variants:any[],markets:string[]|null=['japan'],make='Suzuki',model='Alto'):CalculationIndex{
 const models={x:compileModelFacts({id:'m',make,model,revision:'r',variants:variants.map((v,i)=>({
  id:String(i),year:2023,trim:'equipment '+i,status:'review',chassisCode:'HA37S',...v,
  researchEvidence:{checkedIdentity:{make,model,year:2023,trim:'equipment '+i},fields:['drive'],values:{drive:v.drive},
   source:{type:'manufacturer',url:'https://example.invalid/japan-drive-fixture',...(markets?{markets}:{})}},
 }))})};
 return {version:1,digest:checksum(models),manifestDigest:'m',createdAt:'now',models};
}
const offer={market:'japan',make:'Suzuki',model:'Alto',year:2023,trim:'L',operational:{chassisCode:'5BA-HA37S'}};
test('shared chassis never selects between FWD and AWD or undocumented drive',()=>{
 for(const second of ['awd',undefined])assert.equal(enrichJapanDrive(offer,index([{drive:'fwd'},{drive:second,fuel:'petrol'}])).drive,undefined);
 assert.equal(enrichJapanDrive(offer,index([{drive:'fwd'},{}])).drive,undefined);
 const known=index([{drive:'fwd'},{drive:'fwd'}]);assert.equal(enrichJapanDrive(offer,known).drive,'fwd');
 for(const patch of [{year:2022},{model:'Lapin'},{make:'Toyota'},{operational:{chassisCode:'HA97S'}}])assert.equal(enrichJapanDrive({...offer,...patch},known).drive,undefined);
 assert.equal(enrichJapanDrive({...offer,drive:'awd'},known).drive,'awd');
});
test('explicit source drive works independently of trim naming and never guesses 2WD',()=>{
 assert.equal(explicitJapanDrive('Coolmen Prestige 4WD'),'awd');
 for(const name of ['2WD','COMFORT','AWD FWD','4WD 2WD','FFLINE'])assert.equal(explicitJapanDrive(name),undefined);
 assert.equal(enrichJapanDrive({...offer,trim:'L 4WD'},index([{drive:'fwd'},{drive:'awd'}])).drive,'awd');
 assert.equal(enrichJapanDrive({...offer,trim:'L 4WD'},index([{drive:'fwd'}])).drive,'awd');
});
test('drive selection is validated locally while LIST and COUNT retain ordinary source SQL',()=>{
 for(const table of ['stats','main'] as const)for(const aggregate of [undefined,'count'] as const){
  const ordinary=ajesQuery({table,aggregate});
  for(const drive of ['awd','fwd','rwd','awd|fwd']){
   const query=ajesQuery({table,drive,aggregate});
   assert.equal(query.sql,ordinary.sql,'same non-drive inputs retain exactly the ordinary wire query');
   assert.doesNotMatch(query.sql,/\bpriv\b/i,'drive classification does not add a provider predicate');
   if(!aggregate){assert.match(query.sql,/^select \* from /);assert.match(query.sql,/limit /);}
  }
 }
 for(const table of ['china','korea'])assert.throws(()=>ajesQuery({table,drive:'awd'}),/ajes_invalid_query/);
 assert.equal(ajesQuery({drive:'fwd'},index([{drive:'fwd'}])).sql,ajesQuery({}).sql,'local annual knowledge cannot change source SQL');
 assert.equal(enrichJapanDrive(offer,index([{drive:'fwd'}])).drive,'fwd');
 for(const value of ["awd' OR 1=1",'',undefined,null,42,[],{},'AWD','awd|unknown','awd|','|awd','awd||fwd','awd,fwd',Array(21).fill('awd').join('|')]){
  assert.throws(()=>validateJapanDriveSelection(value as any),/ajes_invalid_query/);
  if(value)assert.throws(()=>ajesQuery({drive:value}),/ajes_invalid_query/);
 }
 assert.deepEqual(validateJapanDriveSelection(Array(20).fill('awd').join('|')),['awd'],'the existing twenty-choice bound and deduplication remain');
});

test('reviewed annual facts apply across markets, never an inferred country or an unverified observation',()=>{
 assert.equal(enrichJapanDrive(offer,index([{drive:'fwd'}],null)).drive,undefined);
 for(const market of ['china','korea','europe','uae','georgia'])assert.equal(enrichJapanDrive(offer,index([{drive:'fwd'}],[market])).drive,'fwd');
 assert.equal(enrichJapanDrive(offer,index([{drive:'fwd'}],['japan'])).drive,'fwd');
 const models={x:compileModelFacts({id:'m',make:'Suzuki',model:'Alto',revision:'r',variants:[{
  id:'v',year:2023,trim:'L',status:'observed',markets:['china'],chassisCode:'HA37S',drive:'fwd',
 }]})};
 const legacy:CalculationIndex={version:1,digest:checksum(models),manifestDigest:'m',createdAt:'now',models};
 assert.equal(enrichJapanDrive(offer,legacy).drive,undefined);
});

test('relevant annual ambiguity and a disagreement with reviewed chassis cannot fall through to registry AWD',()=>{
 const honda={market:'japan',make:'Honda',model:'CR-V',year:2023,trim:'X',chassisCode:'RE4'};
 for(const variants of [[{drive:'fwd'}],[{drive:'awd'},{drive:'fwd'}],[{drive:'awd'},{}]]){
  const facts=index(variants.map(v=>({...v,chassisCode:'RE4'})),['japan'],'Honda','CR-V');
  const result=resolveJapanDrive(honda,facts);
  assert.equal(result.drive,undefined);assert.equal(result.blocked,true);
  assert.equal(enrichJapanDrive(honda,facts).drive,undefined);
  assert.equal(enrichJapanDrive({...honda,operational:{raw:{sourceDrive:'FF'}}},facts).drive,'fwd');
 }
 assert.equal(enrichJapanDrive(honda,index([{chassisCode:'RE4',drive:'awd'}],['japan'],'Honda','CR-V')).drive,'awd');
 assert.equal(enrichJapanDrive({...honda,make:'Honda Of Thailand'},index([{chassisCode:'RE4',drive:'awd'}],['japan'],'Honda','CR-V')).drive,'awd');
});

test('PRIV 2WD is an AWD exclusion; placeholders can use proof and mixed source tokens cannot',()=>{
 const honda={market:'japan',make:'Honda',model:'CR-V',chassisCode:'RE4',trim:''};
 for(const value of ['', '---','unknown'])assert.equal(enrichJapanDrive({...honda,operational:{raw:{sourceDrive:value}}}).drive,'awd');
 for(const value of ['2WD','2WD/4WD','FF,FULLTIME4WD','NOT AWD']){
  assert.equal(enrichJapanDrive({...honda,operational:{raw:{sourceDrive:value}}}).drive,undefined,value);
 }
 assert.equal(enrichJapanDrive({...honda,chassisCode:'RE3',operational:{raw:{sourceDrive:'2WD'}}}).drive,'fwd');
 assert.equal(enrichJapanDrive({...honda,chassisCode:'UNKNOWN',operational:{raw:{sourceDrive:'2WD'}}}).drive,undefined);
 assert.equal(enrichJapanDrive({...honda,trim:'2WD FWD',operational:{raw:{sourceDrive:'AWD'}}}).drive,'awd');
 assert.equal(enrichJapanDrive({...honda,chassisCode:'UNKNOWN',operational:{raw:{sourceDrive:'4W'}}}).drive,'awd');
 assert.equal(enrichJapanDrive({...honda,drive:'rwd',operational:{raw:{sourceDrive:'AWD'}}}).drive,'rwd');
});

test('bounded available title/description evidence supports drive without guessing equipment, 4WS or conditional text',()=>{
 const base={market:'japan',make:'Fixture',model:'Car',trim:'Standard',chassisCode:'UNKNOWN'};
 const positives=[['4x4','awd'],['xDrive20d','awd'],['quattro','awd'],['4MATIC+','awd'],['e-Four','awd'],['FULLTIME4WD','awd'],['полный привод','awd'],['Привод: 4W','awd'],['drive 4W','awd'],['front-wheel drive','fwd'],['задний привод','rwd']];
 for(const [description,expected] of positives){
  assert.equal(enrichJapanDrive({...base,operational:{sourceDescription:description}}).drive,expected,description);
  assert.equal(enrichJapanDrive({...base,sourceTitle:'Fixture '+description}).drive,expected,description);
 }
 for(const description of ['4WS','four-wheel steering','4W','lighting 4W','COMFORT','4WD車','ヒーテッドドアミラー（4WD車）','not AWD','NON4WD','AWD unavailable','AWD not available','не полный привод','2WD/4WD','FWD AWD','AWD?','optional AWD','available with AWD','4WD models have heated mirrors']){
  assert.equal(enrichJapanDrive({...base,operational:{sourceDescription:description}}).drive,undefined,description);
 }
 assert.equal(enrichJapanDrive({...base,model:'Fixture AWD'}).drive,'awd');
 assert.equal(enrichJapanDrive({...base,trim:'AWD',sourceTitle:'FWD'}).drive,undefined);
 assert.equal(enrichJapanDrive({...base,trim:'drive',sourceDescription:'4W'}).drive,undefined);
 assert.equal(resolveJapanDrive({...base,trim:'AWD',sourceDescription:'x'.repeat(JAPAN_DRIVE_TEXT_LIMIT+1)}).reason,'text_limit');
 assert.equal(enrichJapanDrive({...base,market:'korea',trim:'AWD'}).drive,undefined);
});

test('adjacent negative and conditional prose cannot be replaced with a lower chassis proof',()=>{
 const base={market:'japan',make:'Honda',model:'CR-V',trim:'X',chassisCode:'RE4'};
 for(const description of ['AWD is not available','not equipped with AWD','not fitted with an AWD',
  'not an AWD','without any AWD','does not have AWD','AWD is absent','quattro unavailable',
  'AWD available as an option','4WD is optional','AWD (optional)','optionally AWD']){
  const value={...base,operational:{sourceDescription:description}};
  assert.equal(resolveJapanDrive(value).blocked,true,description);
  assert.equal(enrichJapanDrive(value).drive,undefined,description);
  assert.equal(enrichJapanDrive({...value,operational:{...value.operational,raw:{sourceDrive:'4WD'}}}).drive,'awd',description+' keeps source priority');
 }
 assert.equal(explicitJapanDrive('No accidents, AWD'),'awd','unrelated negation is not a drive denial');
});

test('short FF and FR codes classify only source PRIV or grade, never model names or general prose',()=>{
 const base={market:'japan',make:'Fixture',model:'Car',trim:'Standard',chassisCode:'UNKNOWN'};
 for(const patch of [{make:'Ferrari',model:'FF'},{make:'Honda',model:'FR-V'},
  {sourceTitle:'Ferrari FF'},{sourceDescription:'Honda FR-V'},{description:'FF'},{info:'FR'},
  {operational:{sourceTitle:'FF',sourceDescription:'FR'}},{operational:{raw:{title:'FF',description:'FR'}}}]){
  assert.equal(enrichJapanDrive({...base,...patch}).drive,undefined,JSON.stringify(patch));
  assert.equal(enrichJapanDrive({...base,...patch,trim:'4WD'}).drive,'awd','a name cannot contradict a real grade');
 }
 for(const [code,drive] of [['FF','fwd'],['FR','rwd']]){
  assert.equal(enrichJapanDrive({...base,trim:'X ('+code+')'}).drive,drive);
  assert.equal(enrichJapanDrive({...base,operational:{raw:{sourceDrive:code}}}).drive,drive);
  assert.equal(enrichJapanDrive({...base,trim:code,sourceDescription:'AWD'}).drive,undefined,'qualified evidence still conflicts across fields');
  assert.equal(enrichJapanDrive({...base,trim:code,sourceDescription:'NOT '+code}).drive,undefined,'negative evidence remains global');
 }
 assert.equal(enrichJapanDrive({...base,make:'Honda',model:'FR-V',sourceDescription:'FWD'}).drive,'fwd');
 assert.equal(enrichJapanDrive({...base,make:'Ferrari',model:'FF',sourceDescription:'AWD'}).drive,'awd');
});
