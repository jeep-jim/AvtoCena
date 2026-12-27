import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {compareRepairPrices} from '../scripts/operations/uae-management-readback-52175757324.mjs';

test('compares exact published offer ids while exporting only aggregate pricing evidence',()=>{
  const before=new DatabaseSync(':memory:'),after=new DatabaseSync(':memory:');
  try{
    for(const db of [before,after])db.exec('CREATE TABLE offers(id TEXT PRIMARY KEY,projection_json TEXT,full_json TEXT)');
    const put=(db,id,total,seller,detail)=>db.prepare('INSERT INTO offers VALUES (?,?,?)').run(id,
      JSON.stringify({totalRub:total,sellerPriceRub:seller}),JSON.stringify(detail));
    for(const id of ['kept','seller','empty','absent'])put(before,id,100,90,{engineCc:1500,powerHp:110,sourcePrice:2000});
    put(after,'kept',100,90,{engineCc:1500,powerHp:110});
    put(after,'seller',null,90,{engineCc:1500,sourcePrice:2000,calculationSnapshot:{missing:['missing_power_hp','unknown_detail']}});
    put(after,'empty',null,null,{powerHp:115,sourcePrice:2000});
    put(after,'replacement',150,100,{engineCc:2000});
    const result=compareRepairPrices({before,after});
    assert.deepEqual(result,{previous:{rows:4,priced:4},candidate:{rows:4,priced:2},
      transitions:{priced:1,sellerOnly:1,unpriced:1,absent:1},lostFields:{engineCc:1,powerHp:1},
      changedFields:{engineCc:1,powerHp:2},missing:{no_recorded_code:1,missing_power_hp:1,other:1}});
    assert.doesNotMatch(JSON.stringify(result),/unknown_detail|replacement|kept/);
  }finally{before.close();after.close();}
});
