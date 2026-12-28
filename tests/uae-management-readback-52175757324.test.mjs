import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {compareRepairPrices,exactDuplicateFacts,instrumentAnnualSpecification} from '../scripts/operations/uae-management-readback-52175757324.mjs';

test('compares exact published offer ids while exporting only aggregate pricing evidence',()=>{
  const before=new DatabaseSync(':memory:'),after=new DatabaseSync(':memory:');
  try{
    for(const db of [before,after])db.exec('CREATE TABLE offers(id TEXT PRIMARY KEY,projection_json TEXT,full_json TEXT)');
    const put=(db,id,total,seller,detail)=>db.prepare('INSERT INTO offers VALUES (?,?,?)').run(id,
      JSON.stringify({totalRub:total,sellerPriceRub:seller}),JSON.stringify(detail));
    const variants=[{modelId:'test-model',variantId:'private-1',kind:'manual'},
      {modelId:'test-model',variantId:'private-2',kind:'manufacturer'}];
    for(const id of ['kept','seller','empty','absent'])put(before,id,100,90,{engineCc:1500,powerHp:110,sourcePrice:2000,
      ...(id==='seller'?{operational:{encyclopediaCalculation:{matchMethod:'exact_trim',
        provenance:{engineCc:variants,powerHp:[variants[0]]}}}}:{})});
    put(after,'kept',100,90,{engineCc:1500,powerHp:110});
    put(after,'seller',null,90,{engineCc:1500,sourcePrice:2000,calculationSnapshot:{missing:['missing_power_hp','unknown_detail']}});
    put(after,'empty',null,null,{powerHp:115,sourcePrice:2000});
    put(after,'replacement',150,100,{engineCc:2000});
    const result=compareRepairPrices({before,after});
    assert.deepEqual(result,{previous:{rows:4,priced:4},candidate:{rows:4,priced:2},
      transitions:{priced:1,sellerOnly:1,unpriced:1,absent:1},lostFields:{engineCc:1,powerHp:1},
      changedFields:{engineCc:1,powerHp:2},missing:{no_recorded_code:1,missing_power_hp:1,other:1},
      oldEvidence:[
        {matchMethod:'exact_trim',engine:{facts:2,distinctModifications:2,kinds:['manual','manufacturer']},
          power:{facts:1,distinctModifications:1,kinds:['manual']},candidateEvidencePresent:false},
        {matchMethod:'unrecorded',engine:{facts:0,distinctModifications:0,kinds:[]},
          power:{facts:0,distinctModifications:0,kinds:[]},candidateEvidencePresent:false}
      ]});
    assert.doesNotMatch(JSON.stringify(result),/unknown_detail|replacement|kept|private-1|private-2/);
  }finally{before.close();after.close();}
});

test('only identical facts for the referenced modification are collapsed',()=>{
  const a={modelId:'m',variantId:'v',revision:'r',constraints:{fuel:'petrol',year:2022},values:{engineCc:1998},sources:{engineCc:{kind:'manual'}}};
  const copy={...a,constraints:{year:2022,fuel:'petrol'}};
  const diffValue={...a,values:{engineCc:2298}};
  const diffRevision={...a,revision:'later'};
  const other={...a,variantId:'unreviewed'};
  const result=exactDuplicateFacts({models:{one:[a,copy,diffValue,diffRevision,other,other]}},[a]);
  assert.equal(result.matching,4);assert.equal(result.removed,1);
  assert.deepEqual(result.index.models.one,[a,diffValue,diffRevision,other,other]);
});

test('the scope of the offline trace is pinned to the reviewed decision points',()=>{
  assert.throws(()=>instrumentAnnualSpecification('different producer'),/trace_source/);
});
