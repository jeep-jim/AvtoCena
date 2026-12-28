import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {collectUaeSource} from '../scripts/catalog-next/uae-intake.mjs';
import {SYNTHETIC_PAGES,uaeFixture} from './fixtures/catalog-next-uae-source-fixture.mjs';
import {compareRepairPrices,observeRawSpecificationHints,inspectArchivedSpecification} from '../scripts/operations/uae-management-readback-52175757324.mjs';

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

test('inspects only the exact raw offer and exports counts rather than values or identifiers',async()=>{
  const raw=[
    {inner_id:111111,data:{inner_id:111111,horsepower:800}},
    {inner_id:454545,data:{inner_id:454545,engine_size:1998,configuration:'Sport',complectation:'Sport Plus',
      technical_specifications:[{label:'VIN',value:'private-vin'},{label:'Power KW',value:125}],
      unrelated:{horsepower:200},description:'private listing text'}},
  ];
  const result=await observeRawSpecificationHints(raw,'454545');
  assert.deepEqual(result,{matchedRows:1,fieldCounts:{displacement:1,power:1,technicalIdentity:1},distinctSourceEquipment:true});
  assert.doesNotMatch(JSON.stringify(result),/454545|1998|125|Sport|private/);
});

test('accepts missing raw hints but rejects missing or multiply matched source rows',async()=>{
  const raw={inner_id:42,data:{inner_id:42,configuration:'Sport',complectation:'Sport',horsepower:'N/A',engine_size:0}};
  assert.deepEqual(await observeRawSpecificationHints([raw],'42'),{
    matchedRows:1,fieldCounts:{displacement:0,power:0,technicalIdentity:0},distinctSourceEquipment:false});
  await assert.rejects(observeRawSpecificationHints([],'42'),/raw_offer_absent/);
  await assert.rejects(observeRawSpecificationHints([raw,raw],'42'),/raw_offer_match/);
  await assert.rejects(observeRawSpecificationHints([{...raw,data:{inner_id:43}}],'42'),/raw_offer_match/);
});

test('opens saved pages with a valid clock and verifies the bound source before reading the offer',async()=>{
  const pages=structuredClone(SYNTHETIC_PAGES);
  const target=pages[2].result[0];
  target.data.inner_id=target.inner_id;
  target.data.engine_capacity='1998 cc';
  const fixture=uaeFixture({pages});
  fixture.setTime(new Date(Date.now()-60_000).toISOString());
  const capture=await collectUaeSource(fixture.options({deadlineAt:new Date(Date.now()+60_000).toISOString()}));
  const expected={sourceRoot:fixture.root,sourceReceiptSha256:capture.completeSha256,sourceObservedAt:capture.completedAt};
  const storage={read:fixture.storage.read,list:fixture.storage.list};
  const writes=fixture.writes().length,requests=fixture.requests.length;
  const args={identity:fixture.identity,storage,expected,sourceOfferId:target.inner_id};
  const result=await inspectArchivedSpecification(args);
  assert.deepEqual(result,{matchedRows:1,fieldCounts:{displacement:1,power:0,technicalIdentity:0},distinctSourceEquipment:false});
  await assert.rejects(inspectArchivedSpecification({...args,expected:{...expected,sourceReceiptSha256:'0'.repeat(64)}}),/raw_source_binding/);
  assert.equal(fixture.writes().length,writes);
  assert.equal(fixture.requests.length,requests);
  fixture.assertProtected();
});
