import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {reviewGroupedObservation} from './package.mjs';

// Reuse the host's exact Git pin, source allowlist, native import rewrites
// and esbuild settings. Only this in-memory test bundle exposes internals.
const root=path.resolve(process.env.JAPAN_GROUP_COUNT_TEST_RUNTIME||'.japan-group-count-runtime');
const prepared=await reviewGroupedObservation(root);
const nativeRequire=createRequire(path.join(root,'package.json'));
const mod={exports:{}};
new Function('require','module','exports',prepared.source+
 '\nmodule.exports.fixture={compileAjesDriveDictionary,collectAwdGroups,resolveJapanDrive};')(
 name=>name==='server-only'?{}:nativeRequire(name),mod,mod.exports);
const {compileAjesDriveDictionary,collectAwdGroups,resolveJapanDrive}=mod.exports.fixture;
const query={table:'stats',drive:'awd'};
const snapshot={editorial:{revision:'0',entries:{}},calculationIndex:null};
const makePlan=()=>compileAjesDriveDictionary(query,snapshot);
const scalar=n=>({TAG0:String(n)});
const group=(weight,...values)=>{
 const out=scalar(weight);
 let pos=1;
 for(const x of values){
  out['TAG'+pos++]=x===null?null:Buffer.from(x,'utf8').toString('hex').toUpperCase();
  out['TAG'+pos++]=x;
 }
 return out;
};
const chassis=(i,n=1)=>group(n,'HONDA','ZZ'+String(i).padStart(4,'0'));
const zeros=plan=>{
 for(const key of ['invalid','width','invalid11','invalid1','spellingWeight','textWeight','annualWeight'])if(!plan.done(key))plan.accept(key,[scalar(0)]);
};
function pending(weight){
 const plan=makePlan();
 plan.accept('total',[scalar(weight+13)]);
 plan.accept('codes',[group(13,'4WD'),group(weight,null)]);plan.accept('markedWeight',[scalar(0)]);plan.accept('chassisWeight',[scalar(weight)]);
 return plan;
}

test('the native dictionary continues at 250 and ends on a full last page by summed weight',async()=>{
 const seen=[];
 const at=Date.parse('2026-12-12T00:00:00Z'),observedAt=new Date(at).toISOString();
 // 500 distinct groups represent 505 vehicles. Together with direct AWD
 // and FWD groups, the input covers 517 vehicles and exactly 11 AWD.
 const pages=Array.from({length:500},(_,i)=>i===0?group(6,'HONDA','RE4'):chassis(i));
 let active;
 const result=await collectAwdGroups({
  query,snapshot,now:()=>at,assertCurrent:async()=>{},
  onPart:part=>{active=part;},
  read:async part=>{
   const {key,page}=active;
   assert.equal(part.page,page);
   assert.equal(createHash('sha256').update(part.sql).digest('hex'),part.proof.queryHash);
   assert.match(part.sql,/^select count\(\*\)/);
   let driveGroups;
   if(key==='total')driveGroups=[scalar(517)];
   else if(key==='codes')driveGroups=[group(505,null),group(5,'4WD'),group(7,'FF')];
   else if(key==='markedWeight')driveGroups=[scalar(0)];
   else if(key==='chassisWeight')driveGroups=[scalar(505)];
   else if(key==='chassis'){
    seen.push(page);
    assert.ok(page<=2,'a verified full tail must not open a third request');
    const offset=(page-1)*250;
    assert.ok(part.sql.endsWith(' limit '+offset+',250'));
    driveGroups=pages.slice(offset,offset+250);
   }else{
    assert.ok(['invalid','width','invalid11','invalid1','spellingWeight','textWeight','annualWeight'].includes(key),key);
    driveGroups=[scalar(0)];
   }
   return {driveGroups,observedAt,stale:false,sourceReceipt:{
    queryHash:part.proof.queryHash,table:'stats',kind:'count',page,pageSize:part.pageSize,
    outcome:'fresh',stage:'supplier',supplierAttempted:true,observedAt,
   }};
  },
 });
 assert.deepEqual(seen,[1,2]);
 assert.equal(result.sourceTotal,517);
 assert.equal(result.total,11);
 assert.equal(result.groupCount,503);
 assert.match(result.coverageHash,/^[a-f0-9]{64}$/);
});

test('a short final page closes only after the independent partition weight is reached',()=>{
 const p=pending(257);
 p.accept('chassis',Array.from({length:250},(_,i)=>chassis(i)));
 assert.equal(p.done('chassis'),false);
 assert.throws(()=>p.finish(),/incomplete/);
 p.accept('chassis',[chassis(250,4),chassis(251,3)]);
 assert.equal(p.done('chassis'),true);
 zeros(p);
 assert.equal(p.finish(),13);
});

test('direct FWD wins over an AWD grade and conflicting grade tokens cannot inherit AWD',()=>{
 const vehicle={market:'japan',make:'HONDA',model:'CR-V',year:2014,chassisCode:'RE4'};
 assert.equal(resolveJapanDrive({...vehicle,sourceDrive:'FF',trim:'4WD'}).drive,'fwd');
 assert.equal(resolveJapanDrive({...vehicle,trim:'FWD 4WD'}).drive,undefined);
 const p=makePlan();
 p.accept('total',[scalar(30)]);
 p.accept('codes',[group(3,'FF'),group(2,'4WD'),group(25,null)]);
 p.accept('markedWeight',[scalar(3)]);p.accept('chassisWeight',[scalar(22)]);
 p.accept('chassis',[group(11,'HONDA','RE4'),group(9,'HONDA','RE3'),group(2,'HONDA',null)]);
 p.accept('invalid',[scalar(0)]);
 for(const k of ['width','invalid11','invalid1'])p.accept(k,[scalar(0)]);
 p.accept('spellingWeight',[scalar(0)]);
 p.accept('textWeight',[scalar(16)]);
 const grade=(n,trim,code)=>group(n,'HONDA','CR-V',trim,code,null,'Sold');
 p.accept('text',[grade(6,'FWD','RE4'),grade(3,'FWD 4WD','RE4'),grade(7,'AWD','RE3')]);
 p.accept('annualWeight',[scalar(0)]);
 // 2 direct AWD + 14 RE4 - 6 FWD - 3 contradictory + 7 explicit AWD.
 assert.equal(p.finish(),14);
});

test('incomplete, duplicated or overweight grouped pages fail closed',()=>{
 for(const [name,tail,reason] of [
  ['duplicate', [chassis(249),chassis(250)], /duplicate/],
  ['overweight', [chassis(250,3)], /partition_coverage/],
  ['missing HEX pair', [{TAG0:'2',TAG1:'484F4E4441',TAG2:'HONDA',TAG3:'524534'}], /length/],
  ['mismatched HEX pair', [{...chassis(250,2),TAG3:'524534'}], /identity/],
  ['null weight', [{...chassis(250,2),TAG0:null}], /count/],
  ['invalid null pair', [{...chassis(250,2),TAG3:null}], /binary_key/],
  ['empty response', [], /page_size/],
 ]){
  const p=pending(252);
  p.accept('chassis',Array.from({length:250},(_,i)=>chassis(i)));
  assert.throws(()=>p.accept('chassis',tail),reason,name);
  assert.throws(()=>p.finish(),/incomplete/,name);
 }
 const p=pending(251);
 assert.throws(()=>p.accept('chassis',Array.from({length:251},(_,i)=>chassis(i))),/page_size/);
 assert.throws(()=>p.finish(),/incomplete/);
});

test('source mismatch, invalid membership and genuine zero remain distinct',()=>{
 const mismatch=makePlan();
 mismatch.accept('total',[scalar(18)]);
 assert.throws(()=>mismatch.accept('codes',[group(19,'AWD')]),/source_coverage/);
 assert.throws(()=>mismatch.finish(),/incomplete/);
 const invalid=makePlan();
 invalid.accept('total',[scalar(4)]);
 invalid.accept('codes',[group(4,'AWD')]);
 assert.throws(()=>invalid.accept('invalid',[scalar(1)]),/noncanonical_ids/);
 assert.throws(()=>invalid.finish(),/incomplete/);
 const empty=makePlan();
 empty.accept('total',[scalar(0)]);
 assert.equal(empty.finish(),0);
});

test('every ASCII byte is checked on the raw ID with both cases forced from literals',()=>{
 const p=makePlan();
 const sql=p.lanes.find(l=>l.key==='invalid1').sql(1);
 for(const testSql of [sql,sql.toUpperCase(),sql.toLowerCase()]){
  const chars=Array.from(testSql.matchAll(/,(?:(lower|upper)\('([a-z])'\)|'([0-9_-])'),''\)/ig),m=>
    m[3]||(m[1].toLowerCase()==='lower'?m[2].toLowerCase():m[2].toUpperCase()));
  assert.equal(chars.length,64);
  for(let i=0;i<256;i++)assert.equal(chars.includes(String.fromCharCode(i)),/^[A-Za-z0-9_-]$/.test(String.fromCharCode(i)));
 }
 p.accept('total',[scalar(2)]);
 p.accept('width',[scalar(2)]);
 p.accept('invalid11',[scalar(0)]);
 assert.throws(()=>p.accept('invalid1',[scalar(1)]),/noncanonical_ids/);
 assert.throws(()=>p.finish(),/incomplete/);
});
test('the eligibility guard precedes the expensive group keys',()=>{
 const p=makePlan();
 assert.deepEqual(p.lanes.slice(0,3).map(x=>x.key),['total','invalid','width']);
 p.accept('total',[scalar(16)]);
 p.accept('invalid',[scalar(0)]);
 p.accept('codes',[group(5,'4WD'),group(11,'FF')]);
 zeros(p);
 assert.equal(p.finish(),5);
});

test('spelling and ordinary corrections do not double count overlapping text',()=>{
 const p=makePlan();
 p.accept('total',[scalar(3)]);p.accept('codes',[group(3,null)]);
 p.accept('markedWeight',[scalar(0)]);p.accept('chassisWeight',[scalar(3)]);
 p.accept('chassis',[group(3,'HONDA','RE3')]);
 for(const key of ['invalid','width','invalid11','invalid1'])p.accept(key,[scalar(0)]);
 for(const key of ['spelling','text','annual']){
  p.accept(key+'Weight',[scalar(3)]);
  const row=group(3,'HONDA','CR-V','４ＷＤ','RE3',null,'Sold');
  if(key==='annual')Object.assign(row,{TAG13:'2014',TAG14:'2000',TAG15:null,TAG16:null,TAG17:null,TAG18:null});
  p.accept(key,[row]);
 }
 assert.equal(p.finish(),3);
 for(const lane of p.lanes)assert.doesNotMatch(lane.sql(1),/char_length|convert\(|instr\(/i);
});

test('unresolved code selectors tolerate case folding and match the source weight',()=>{
 const p=makePlan();
 p.accept('total',[scalar(9)]);p.accept('codes',[group(1,'4WD'),group(6,'MR'),group(2,null)]);
 assert.equal(p.weights().fallbackWeight,8);
 p.accept('markedWeight',[scalar(0)]);
 const sql=p.lanes.find(l=>l.key==='chassisWeight').sql(1);
 assert.match(sql,/priv is null or length\(priv\)=0/);
 assert.match(sql,/upper\('4D52'\)/);
 assert.throws(()=>p.accept('chassisWeight',[scalar(7)]),/partition_coverage/);
 assert.throws(()=>p.finish(),/incomplete/);
});

test('a short packet with outstanding weight advances by its actual unique group count',()=>{
 const p=pending(301),q=p.lanes.find(l=>l.key==='chassis');
 p.accept('chassis',Array.from({length:250},(_,i)=>chassis(i)));
 assert.ok(q.sql(2).endsWith(' limit 250,250'));
 p.accept('chassis',Array.from({length:50},(_,i)=>chassis(250+i)));
 assert.equal(p.done('chassis'),false);
 assert.ok(q.sql(3).endsWith(' limit 300,250'));
 zeros(p);assert.throws(()=>p.finish(),/incomplete/);
 p.accept('chassis',[chassis(300)]);
 assert.equal(p.finish(),13);
});
test('a missing or repeated remainder after a short page cannot become an exact count',()=>{
 for(const duplicate of [true,false]){
  const p=pending(252);
  p.accept('chassis',Array.from({length:250},(_,i)=>chassis(i)));
  p.accept('chassis',[chassis(250)]);
  zeros(p);assert.throws(()=>p.finish(),/incomplete/);
  assert.throws(()=>p.accept('chassis',duplicate?[chassis(250)]:[]),/duplicate|page_size/);
  assert.throws(()=>p.finish(),/incomplete/);
 }
});

test('paired AJ text failures preserve the column but never include the actual value',()=>{
 for (const [bad,code] of [[null,/null_kuzov/],[{},/type_kuzov/],['Z'.repeat(129),/long_kuzov/]]){
  const p=pending(1);
  assert.throws(()=>p.accept('chassis',[{...chassis(5),TAG4:bad}]),code);
  assert.throws(()=>p.finish(),/incomplete/);
 }
});

test('long AJ grades are evaluated intact up to the native drive-text limit',()=>{
 const p=pending(1);
 p.accept('chassis',[group(1,'HONDA','RE3')]);
 for(const k of ['invalid','width','invalid11','invalid1','spellingWeight','annualWeight'])p.accept(k,[scalar(0)]);
 p.accept('textWeight',[scalar(1)]);
 p.accept('text',[group(1,'HONDA','CR-V','E'.repeat(180)+' X & Y 4WD.','RE3',null,'Sold')]);
 assert.equal(p.finish(),14);
 const invalid=pending(1);invalid.accept('textWeight',[scalar(1)]);
 assert.throws(()=>invalid.accept('text',[group(1,'HONDA','CR-V','X'.repeat(4097),'RE3',null,'Sold')]),/long_grade/);
});

test('pickup candidates need both a possible donor and a rescuable source, native pickup years still count',()=>{
 const pool={
  'toyota:smalltruck':[{year:2020,values:{bodyType:'pickup'},constraints:{},sources:{}}],
  'toyota:heavy':[{year:2022,values:{grossVehicleWeightKg:4000},constraints:{},sources:{}}],
 };
 const p=compileAjesDriveDictionary(query,{...snapshot,calculationIndex:{models:pool}});
 const annual=p.lanes.find(l=>l.key==='annualWeight');
 p.accept('total',[scalar(6)]);p.accept('codes',[group(6,'AWD')]);
 assert.throws(()=>annual.sql(1),/coverage_order/);
 const row=(brand,model,grade)=>group(1,brand,model,grade,null,'AWD','Sold');
 p.accept('spellingWeight',[scalar(2)]);
 p.accept('spelling',[row('TOYOTA','ＨＥＡＶＹ','Base'),row('TOYOTA','OTHER','４ＷＤ')]);
 p.accept('textWeight',[scalar(4)]);
 p.accept('text',[row('TOYOTA','SMALL TRUCK','Base'),row('TOYOTA','BIG TRUCK','Base'),
    row('FORD','MAVERICK','TRUCK'),row('SSANGYONG','MUSSO','TRUCK')]);
 const sql=annual.sql(1);
 assert.ok(sql.includes("upper('HEAVY')"));
 for(const model of ['ＨＥＡＶＹ','SMALL TRUCK','MAVERICK','MUSSO'])assert.ok(sql.includes(Buffer.from(model).toString('hex').toUpperCase()),model);
 for(const model of ['OTHER','BIG TRUCK'])assert.ok(!sql.includes(Buffer.from(model).toString('hex').toUpperCase()),model);
 assert.deepEqual(p.lanes.find(l=>l.key==='spelling').fields,p.lanes.find(l=>l.key==='text').fields);
 assert.ok(p.lanes.findIndex(l=>l.key==='annualWeight')>p.lanes.findIndex(l=>l.key==='text'));
});
test('annual corrections remain active for nonordinary spellings, including a full-width model',()=>{
 const snapshotByYear={...snapshot,calculationIndex:{models:{
  'honda:trial':[{year:2020,make:'HONDA',model:'TRIAL',chassisDriveComplete:true,
   constraints:{chassisCode:'ZZTEST'},values:{drive:'awd'},sources:{drive:{kind:'manufacturer',markets:['japan']}},trims:[]}],
 }}};
 const p=compileAjesDriveDictionary(query,snapshotByYear);
 p.accept('total',[scalar(9)]);p.accept('codes',[group(9,null)]);
 p.accept('markedWeight',[scalar(0)]);p.accept('chassisWeight',[scalar(9)]);p.accept('chassis',[group(9,'HONDA','ZZTEST')]);
 for(const key of ['invalid','width','invalid11','invalid1'])p.accept(key,[scalar(0)]);
 p.accept('spellingWeight',[scalar(9)]);
 const row=group(9,'HONDA','ＴＲＩＡＬ','ＢＡＳＥ','ZZTEST',null,'Sold');
 assert.equal(p.accept('spelling',[row]),0);
 p.accept('textWeight',[scalar(0)]);
 const sql=p.lanes.find(l=>l.key==='annualWeight').sql(1);
 assert.ok(sql.includes(Buffer.from('ＴＲＩＡＬ').toString('hex').toUpperCase()));
 p.accept('annualWeight',[scalar(9)]);
 const yearRow=(n,year)=>({...row,TAG0:String(n),TAG13:String(year),TAG14:'2000',TAG15:null,TAG16:null,TAG17:null,TAG18:null});
 assert.equal(p.accept('annual',[yearRow(4,2019),yearRow(5,2020)]),5);
 assert.equal(p.finish(),5);
});

test('a title and the same trim together can exceed the native drive evidence cap',()=>{
 const p=pending(1);
 p.accept('chassis',[group(1,'HONDA','RE4')]);
 for(const k of ['invalid','width','invalid11','invalid1','spellingWeight'])p.accept(k,[scalar(0)]);
 assert.match(p.lanes.find(l=>l.key==='textWeight').sql(1),/length\(ifnull\(grade,''\)\)>1900/);
 p.accept('textWeight',[scalar(1)]);
 p.accept('text',[group(1,'HONDA','CR-V','X'.repeat(2050),'RE4',null,'Sold')]);
 p.accept('annualWeight',[scalar(0)]);
 assert.equal(p.finish(),13);
});
test('a conservative spelling overmatch is counted once and must agree with the text weight',()=>{
 const make=()=>{
  const p=pending(2);
  p.accept('chassis',[group(2,'HONDA','RE3')]);
  for(const k of ['invalid','width','invalid11','invalid1'])p.accept(k,[scalar(0)]);
  p.accept('spellingWeight',[scalar(2)]);
  const row=group(2,'HONDA','CR-V','4WD!','RE3',null,'Sold');
  assert.equal(p.accept('spelling',[row]),2);
  p.accept('textWeight',[scalar(2)]);
  return {p,row};
 };
 const {p,row}=make();
 assert.equal(p.accept('text',[row]),0);
 p.accept('annualWeight',[scalar(0)]);
 assert.equal(p.finish(),15);
 const other=make();
 assert.throws(()=>other.p.accept('text',[{...row,TAG0:'1'}]),/partition_coverage/);
 assert.throws(()=>other.p.finish(),/incomplete/);
});
test('large grouped windows retain the trailing make and count only its consumed keys',()=>{
 const p=pending(2002);
 const lane=p.lanes.find(l=>l.key==='chassis');
 for(let page=1;page<=8;page++){
  assert.ok(lane.sql(page).endsWith(' limit '+(page-1)*250+',250'));
  p.accept('chassis',Array.from({length:250},(_,i)=>group(1,page===8&&i>=230?'TOYOTA':'HONDA','ZZ'+page+'Q'+i)));
 }
 const next=lane.sql(9);
 assert.ok(next.includes("hex(marka_name)>=upper('544F594F5441')"));
 assert.ok(next.endsWith(' limit 20,250'));
 assert.ok(lane.sql(1).endsWith(' limit 0,250'));
 p.accept('chassis',[group(2,'TOYOTA','ZZ9Q0')]);zeros(p);
 assert.equal(p.finish(),13);
});

import {DatabaseSync} from 'node:sqlite';

// Exercise the real generated predicates on synthetic strings only. The
// surrounding source WHERE is pinned and outside this scalar-expression test.
function candidates(transform=s=>s){
 const db=new DatabaseSync(':memory:');
 db.function('concat',{varargs:true},(...parts)=>parts.join(''));
 const p=makePlan();
 p.accept('total',[scalar(3)]);p.accept('codes',[group(1,'4WD'),group(1,'FF'),group(1,null)]);
 const full=p.lanes.find(l=>l.key==='total').sql(1),prefix='select count(*) from stats where ';
 const head=prefix+'('+full.slice(prefix.length)+') and (';
 const read=name=>{
  const sql=p.lanes.find(l=>l.key===name+'Weight').sql(1);
  assert.ok(sql.startsWith(head)&&sql.endsWith(')'));
  const predicate=transform(sql.slice(head.length,-1));
  return db.prepare('select count(*) n from (select ? marka_name, ? model_name, ? grade, ? priv, ? status) where '+predicate);
 };
 const spelling=read('spelling'),text=read('text'),marked=read('marked');
 return {close:()=>db.close(),marked:(grade,priv=null)=>marked.get('HONDA','CR-V',grade,priv,'Sold').n,spelling:(grade,make='HONDA',model='CR-V',priv=null)=>spelling.get(make,model,grade,priv,'Sold').n,
  text:(model,grade,make='HONDA',priv=null,status='Sold')=>text.get(make,model,grade,priv,status).n};
}

test('spelling accepts ordinary spaces and plus even after literal rewriting, never swallows an entity or a high byte',()=>{
 for(const transform of [s=>s,s=>s.toUpperCase(),s=>s.toLowerCase(),s=>s.replaceAll("' '","''").replaceAll("'+'","' '")]){
  const q=candidates(transform);
  try{
   for(const plain of [null,'',' ','    ','+','A B C','G + L','+ + +','A+B','4WD + Z','2000 + 1500','A # B','N BOX','4X4']){
    assert.equal(q.spelling(plain),0,String(plain));
   }
   const ordinary=' -_./()+:,&*?=!#%[]@~|';
   for(let i=1;i<=127;i++){
    const byte=String.fromCharCode(i);
    assert.equal(q.spelling('A +'+byte+' B'),Number(!/[A-Za-z0-9;]/.test(byte)&&!ordinary.includes(byte)),String(i));
   }
   for(const unusual of ['A &amp; B','&#52;WD','４ＷＤ','車','Б','ç','A\tB','A\nB','A"Z',"F'X",'++\t++']){
    assert.equal(q.spelling(unusual),1,unusual);
    assert.equal(q.spelling(null,unusual),1,unusual);
    assert.equal(q.spelling(null,'HONDA',unusual),1,unusual);
    assert.equal(q.spelling(unusual,'HONDA','CR-V','FF'),0);
   }
  }finally{q.close();}
 }
});

test('benign mixed-case models are ignored while commercial families, statuses and cross-field drive remain covered',()=>{
 const q=candidates();
 try{
  for(const model of ['Corolla','Estima','CR-V  SPORT','Civic','Prius','Rav4','N-Box','Forester',' Camry ','X-Trail']){
   assert.equal(q.text(model,'G','TOYOTA'),0,model);
  }
  for(const [make,model] of [['TOYOTA','Coaster'],['TOYOTA',' DYNA'],['TOYOTA','Toyoace'],
    ['ISUZU','Elf'],['ISUZU','Forward'],['ISUZU','Giga'],['ISUZU','Gala'],['ISUZU','Erga'],
    ['FUSO','Canter'],['MITSUBISHI','Fighter'],['MITSUBISHI','Super Great'],['MITSUBISHI FUSO','Supergreat'],
    ['FUSO','Aero Queen'],['FUSO','Aero Ace'],['FUSO','Rosa'],['UD','Condor'],['NISSAN DIESEL','Quon'],
    ['MAZDA','Titan'],['NISSAN','Civilian']]){
    assert.equal(q.text(model,'G',make),1,make+' '+model);
  }
  assert.equal(q.text('N BOX','Base','HONDA',null,'Unsold'),1);
  assert.equal(q.text('N BOX','Base','HONDA',null,'Sold   '),0);
  assert.equal(q.text('E  ','  FOUR'),1);
  assert.equal(q.text('  ','Base'),1);
  assert.equal(q.text('Forester','RWD'),1);
  assert.equal(q.text('Forester','4WD','SUBARU','FF'),0);
 }finally{q.close();}
});

const kanaCode=n=>'&#'+n+';';
const kanaSeries=(...ns)=>ns.map(kanaCode).join('');

test('only decimal references to U+FF61..U+FF9F are ordinary among the fullwidth block and its neighbours',()=>{
 const q=candidates();
 try{
  for(let n=65000;n<=66000;n++){
   const s=kanaCode(n);
   assert.equal(q.spelling(s),Number(n<65377||n>65439),s);
   if(n>=65377&&n<=65439){
    const rendered=String.fromCodePoint(n).normalize('NFKC').toUpperCase();
    assert.doesNotMatch(rendered,/[A-Z0-9\s&#;А-ЯЁ二輪摩托车車工程机械货卡轻微오토바이]/);
    assert.equal(q.spelling(null,s),1);
    assert.equal(q.spelling(null,'HONDA',s),1);
   }
  }
 }finally{q.close();}
});

test('every pair of halfwidth characters preserves the native bus and motorcycle checks',()=>{
 const q=candidates();
 try{
  for(let a=65377;a<=65439;a++)for(let b=65377;b<=65439;b++){
   const s=kanaSeries(a,b),normalized=String.fromCodePoint(a,b).normalize('NFKC');
   assert.equal(q.spelling(s),Number(normalized.includes('バ')),s);
   assert.equal(q.spelling('G '+kanaCode(a)+' + '+kanaCode(b)+' BASE'),0);
  }
  assert.equal(q.spelling(kanaSeries(65418,65438,65405)),1);
  assert.equal(q.spelling(kanaSeries(65397,65392,65412,65418,65438,65394)),1);
 }finally{q.close();}
});

test('mixed numeric encodings, named escapes, entities at both decode depths and neighboring markers stay visible',()=>{
 for(const transform of [s=>s,s=>s.toUpperCase(),s=>s.toLowerCase(),s=>s.replaceAll("' '","''").replaceAll("'+'","' '")]){
  const q=candidates();
  try{
   const kana=kanaSeries(65378,65412,65415,65379);
   for(const other of ['&#6538;','&#6543;','&#65438;Y&#653810;','&#654387;','&#065412;','&#xFF61;','&#XFF8A;',
     '&#65319;','&#65316;','&#65299;','&#32;','&#39;','&#38;','&#12496;','&nbsp;','&aMp;#65418;','&lt;','&quot;','&apos;','&#24037;',
     'バス','&#12495;&#65438;','&#65418;&#12441;','&#65418;&#65438;', 'Bb3cScC&#65;']){
    assert.equal(q.spelling(kana+other+kana),1,other);
   }
   assert.equal(q.spelling(kana+' + '+kana+' BASE'),0);
   assert.equal(q.spelling(kana+' 4WD'),0);
   assert.equal(q.marked(kana+' 4WD'),1,'edge marker contributes directly');
   assert.equal(q.text('CR-V',kana+' 4WD'),0,'no second correction for the same token');
   assert.equal(q.marked(kana+' 4WD','FF'),0);
   assert.equal(q.text('CR-V',kana+' 4WD FF'),1,'conflict still requires admission');
   assert.equal(q.text('CR-V',kana+' TRUCK'),1);
   assert.equal(q.text('CR-V',kana+' FF'),1);
  }finally{q.close();}
 }
});

test('compact spelling leaves all final drive and admission changes with native functions',()=>{
 const plain=kanaSeries(65418,65394,65420),bus=kanaSeries(65418,65438,65405);
 const p=makePlan();
 p.accept('total',[scalar(22)]);
 p.accept('codes',[group(22,null)]);
 p.accept('markedWeight',[scalar(0)]);
 p.accept('chassisWeight',[scalar(22)]);
 p.accept('chassis',[group(7,'HONDA','RE3'),group(15,'HONDA','RE4')]);
 for(const k of ['invalid','width','invalid11','invalid1'])p.accept(k,[scalar(0)]);
 const grade=(weight,t,c)=>group(weight,'HONDA','CR-V',t,c,null,'Sold');
 p.accept('spellingWeight',[scalar(2)]);
 assert.equal(p.accept('spelling',[grade(2,bus,'RE4')]),-2);
 p.accept('textWeight',[scalar(16)]);
 assert.equal(p.accept('text',[grade(7,plain+' AWD','RE3'),grade(4,plain+' FF','RE4'),
  grade(3,plain+' TRUCK','RE4'),grade(2,plain+' 4WD FWD','RE4')]),-2);
 p.accept('annualWeight',[scalar(0)]);
 assert.equal(p.finish(),11);
});

test('marked AWD stays distinct from remaining chassis, with all applicable native text vetoes',()=>{
 const p=makePlan();p.accept('total',[scalar(110)]);
 p.accept('codes',[group(100,null),group(10,'FF')]);
 p.accept('markedWeight',[scalar(60)]);
 p.accept('chassisWeight',[scalar(40)]);
 p.accept('chassis',[group(11,'HONDA','RE4'),group(29,'HONDA','RE3')]);
 for(const key of ['invalid','width','invalid11','invalid1','spellingWeight','annualWeight'])p.accept(key,[scalar(0)]);
 const grades=['4WD NOT AVAILABLE','FWD 4WD','OPTIONAL 4WD','NO 4WD','4WD FF','4WD ?','4WD MODEL','2WD 4WD'];
 const q=candidates();
 try{
  for(const value of grades)assert.equal(q.text('CR-V',value),1,value);
  for(const value of ['4WD','4WD S','SPORT 4WD'])assert.equal(q.text('CR-V',value),0,value);
  assert.equal(q.text('BOX TRUCK','4WD'),1);
 }finally{q.close();}
 p.accept('textWeight',[scalar(grades.length+1)]);
 p.accept('text',[...grades.map(g=>group(1,'HONDA','CR-V',g,'RE3',null,'Sold')),group(1,'HONDA','BOX TRUCK','4WD','RE3',null,'Sold')]);
 assert.equal(p.finish(),60+11-grades.length-1);
 const m=makePlan();m.accept('total',[scalar(10)]);m.accept('codes',[group(10,null)]);
 m.accept('markedWeight',[scalar(8)]);assert.throws(()=>m.accept('chassisWeight',[scalar(3)]),/partition_coverage/);
});
