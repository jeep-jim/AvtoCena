import test from 'node:test';
import assert from 'node:assert/strict';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {collectAwdGroups} from '../apps/web/lib/catalog/japan-awd-engine';

test('national count is closed over the native client, with no listing or persistent source write',async t=>{
 const visitor='192.0.2.10';
 let key='',queries=0,reservations=0,writes=0;
 const track=async()=>{writes++;};
 const c=createAjesClient({
  assertEnabled:async()=>{},password:()=> 'fixture-secret',
  reserve:async(table,kind)=>{assert.equal(table,'stats');assert.equal(kind,'count');reservations++;},
  readQuery:async()=>{await track();return null;},saveQuery:track,saveAggregateEvidence:track,
  fetcher:async(url,options)=>{
   queries++;
   assert.equal(options?.method,'POST');
   assert.equal(new URL(String(url)).searchParams.get('ip'),visitor);
   assert.equal(new URL(String(url)).searchParams.has('sql'),false);
   const sql=new URLSearchParams(String(options?.body)).get('sql');
   assert.ok(sql?.startsWith('select count(*)'));
   assert.doesNotMatch(sql!,/select \*/i);
   const value=(n:number,...items:(string|null)[])=>{
    const row:Record<string,unknown>={TAG0:String(n)};
    items.forEach((v,i)=>{row['TAG'+(i*2+1)]=v===null?null:Buffer.from(v).toString('hex').toUpperCase();row['TAG'+(i*2+2)]=v;});
    return row;
   };
   const rows=key==='total'?[value(289)]:key==='codes'?[value(120,'4WD'),value(22,null),value(147,'FF')]:
     key==='chassisWeight'?[value(22)]:key==='chassis'?[value(17,'HONDA','RE4'),value(5,'HONDA','RE3')]:[value(0)];
   return new Response(JSON.stringify(rows));
  }
 });
 await assert.rejects(c.readGroupedCount({table:'stats',sql:'select count(*) from stats'} as any,visitor));
 assert.equal(queries,0);
 const result=await collectAwdGroups({query:{table:'stats',drive:'awd'},
  snapshot:{calculationIndex:null,editorial:{revision:'test',entries:{}}},assertCurrent:async()=>{},
  onPart:p=>{key=p.key;},read:p=>c.readGroupedCount(p,visitor)});
 assert.equal(result?.total,137);
 assert.equal(result?.sourceTotal,289);
 assert.equal(result?.pages,queries);
 assert.equal(reservations,queries);
 assert.equal(writes,0);

 // Reproduce a long reservation, delayed response and stalled POST using
 // the real admission, abort, receipt and cooldown paths without network.
 t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()});
 for(const scenario of ['recover','revision','repeat','refusal']){
  let attempts=0,quota=0,checks=0,waited=false;
  const requests:string[]=[];
  const client=createAjesClient({
   assertEnabled:async()=>{},password:()=> 'fixture-secret',
   reserve:async()=>{if(++quota===1)t.mock.timers.tick(123_578);},
   fetcher:async(_url,options)=>{
    requests.push(String(options?.body));
    if(++attempts===1){
     assert.equal(options?.signal?.aborted,false);
     t.mock.timers.tick(123_578);
     assert.equal(options?.signal?.aborted,false);
     return Response.json([{TAG0:'1'}]);
    }
    if(scenario==='refusal')return new Response('bot');
    if(attempts===2||scenario==='repeat'){
     t.mock.timers.tick(150_001);
     assert.equal(options?.signal?.aborted,true);
     if(attempts===2)setImmediate(()=>{waited=true;t.mock.timers.tick(30_100);});
     throw new Error('fixture transport abort');
    }
    assert.ok(waited&&checks>=2);
    return Response.json(key==='codes'?[{TAG0:'1',TAG1:'345744',TAG2:'4WD'}]:[{TAG0:'0'}]);
   },
  });
  const task=collectAwdGroups({query:{table:'stats',drive:'awd'},
   snapshot:{calculationIndex:null,editorial:{revision:'test',entries:{}}},
   assertCurrent:async()=>{if(++checks>1&&scenario==='revision')throw Error('fixture revision');},
   onPart:p=>{key=p.key;},read:p=>client.readGroupedCount(p,visitor)});
  if(scenario==='recover'){
   const observed=await task;
   assert.equal(observed?.total,1);
   assert.equal(observed?.pages,attempts-1);
   assert.equal(requests[1],requests[2]);
   assert.equal(new Set(requests).size,attempts-1);
  }else{
   await assert.rejects(task,scenario==='revision'?/fixture revision/:scenario==='repeat'?/request_timeout/:/visitor_restricted/);
   assert.equal(attempts,scenario==='repeat'?3:2);
  }
  assert.equal(quota,attempts);
 }
});

import {DatabaseSync} from 'node:sqlite';
import {compileAjesDriveDictionary} from '../apps/web/lib/catalog/ajes-drive-dictionary';
import {bindSharedChassis} from '../apps/web/lib/encyclopedia/shared-chassis-drive';

test('AJ annual correction selects actual year/model/code combinations and keeps independent admission risks',()=>{
 const index:any={manifestDigest:'fixtures',models:{
  'honda:crv':[{year:2021,make:'HONDA',model:'CR-V',chassisDriveComplete:true,
   constraints:{chassisCode:'RE4'},values:{drive:'awd'},sources:{drive:{kind:'manufacturer',markets:['japan']}},trims:[]}],
  'honda:heavy':[{year:2022,values:{grossVehicleWeightKg:4000},constraints:{},sources:{}}],
  'honda:truck2':[{year:2016,values:{bodyType:'bus'},constraints:{},sources:{}}],
 }};
 bindSharedChassis(index,{version:1,kind:'shared-chassis-drive',manifestDigest:'fixtures',rows:[
  {make:'HONDA',model:'FIT',year:2020,chassisCode:'ZZTEST',status:'review',drive:null}
 ]});
 const p=compileAjesDriveDictionary({table:'stats',drive:'awd'},{calculationIndex:index,editorial:{revision:'r',entries:{}}})!;
 const group=(n:number,...parts:(string|null)[])=>{
  const row:Record<string,string|null>={TAG0:String(n)};let i=1;
  for(const value of parts){
   row['TAG'+i++]=value===null?null:Buffer.from(value).toString('hex').toUpperCase();
   row['TAG'+i++]=value;
  }
  return row;
 };
 const sql=(kind:string)=>p.lanes.find(x=>x.key===kind)!.sql(1);
 p.accept('total',[group(12)]);p.accept('codes',[group(9,null),group(3,'4WD')]);
 p.accept('markedWeight',[group(1)]);p.accept('chassisWeight',[group(8)]);
 p.accept('spellingWeight',[group(2)]);
 p.accept('spelling',[group(1,'HONDA','ＣＲ－Ｖ','G','RE4',null,'Sold'),group(1,'HONDA','CR-V','Ｇ','RE3',null,'Sold')]);
 p.accept('textWeight',[group(0)]);
 assert.throws(()=>sql('annualWeight'),/coverage_order/);
 p.accept('chassis',['RE4','DBA-RE4','ＲＥ４','RE3','ZZTEST','ZZ2','RE4&#32;','ABC-RE4'].map(k=>group(1,'HONDA',k)));
 const head='select count(*) from stats where (';
 const prefix=head+sql('total').slice(head.length-1)+') and (';
 const annual=sql('annualWeight');
 assert.ok(annual.startsWith(prefix)&&annual.endsWith(')'));
 const q=annual.slice(prefix.length,-1);
 const db=new DatabaseSync(':memory:');
 try{
  for(const condition of [q,q.toUpperCase(),q.toLowerCase(),q.replaceAll("' '","''").replaceAll("'+'","' '")]){
   const check=db.prepare('select count(*) as n from (select cast(? as integer) as year, ? as model_name, ? as kuzov, ? as priv, ? as grade) where '+condition);
   const chosen=(year:number,model:string,code:string|null,priv:string|null=null,grade='G')=>check.get(year,model,code,priv,grade)?.n;
   for(const code of ['RE4','DBA-RE4','ＲＥ４','RE4&#32;'])assert.equal(chosen(2021,'Cr-v',code),1);
   assert.equal(chosen(2021,'ＣＲ－Ｖ','RE4'),1);
   assert.equal(chosen(2021,'CR+V','RE4'),1);
   assert.equal(chosen(2021,'CR-V','ABC-RE4'),0);
   assert.equal(chosen(2021,'CR-V','RE3'),0);
   assert.equal(chosen(2021,'CR-V','RE4','4WD'),0);
   assert.equal(chosen(2021,'CR-V','RE4',null,'4WD Sport'),0);
   assert.equal(chosen(2020,'CR-V','RE4'),0);
   assert.equal(chosen(2020,'Fit','ZZTEST'),1);
   assert.equal(chosen(2020,'Fit','ZZ2'),0);
   assert.equal(chosen(2022,'Heavy',null,'4WD'),1);
   assert.equal(chosen(2016,'Truck 2','RE3','4WD'),1);
   assert.equal(chosen(2016,'Heavy',null,'4WD'),0);
   assert.equal(chosen(2022,'Truck 2','RE3','4WD'),0);
  }
 }finally{db.close();}
});
