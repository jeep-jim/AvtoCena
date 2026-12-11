import './helpers/server-only-hook.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {europeFixture,europeRow,prepareFixtureOffer} from './helpers/europe-local-reader-fixture.mjs';
import {searchLocalEurope,readLocalEuropeOffer,resetLocalEuropeReaderForTests,initializeLocalEuropeReader,europeLocalOfferGuard} from '../apps/web/lib/catalog/europe-local-reader';
import {getJsonStorage} from '../apps/web/lib/data';

test('current prepared Europe list and detail recover saved title identity with zero mutable or network reads',async t=>{
  const models=[{make:'Fiat',model:'500 X',aliases:[],makeAliases:[]}];
  const input=europeRow('60564485047520',{make:'Other',model:'Other',year:2023,engineCc:1248,powerHp:95,mileageKm:99000,
    sourceTitle:'Other Fiat 500X 1.3 MJet Telecamera'});
  const unknown=europeRow('60564485047521',{make:'Other',model:'Other',sourceTitle:'Other'});
  const f=await europeFixture(t,{offers:[input,unknown],models,prepareOffer:(offer:any,cities:any)=>{
    const prepared=prepareFixtureOffer(offer,cities);delete prepared.projection.sourceTitle;return prepared;
  }});
  const oldRoot=process.env.CATALOG_EUROPE_LOCAL_ROOT;
  await resetLocalEuropeReaderForTests();process.env.CATALOG_EUROPE_LOCAL_ROOT=f.root;
  t.after(async()=>{await resetLocalEuropeReaderForTests();if(oldRoot===undefined)delete process.env.CATALOG_EUROPE_LOCAL_ROOT;else process.env.CATALOG_EUROPE_LOCAL_ROOT=oldRoot;});
  let storage=0,network=0;
  t.mock.method(getJsonStorage(),'readJson',async()=>{storage++;throw Error('mutable_identity_lookup_forbidden');});
  t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('network_identity_lookup_forbidden');});
  const page=(await searchLocalEurope({market:'europe',city:'Москва'}))!;
  assert.equal(page.total,2);assert.equal(page.items.length,2);
  const card=page.items.find((row:any)=>row.id===input.id)!;
  const detail=(await readLocalEuropeOffer(input.id,'Москва',f.manifest.generationId))!.offer!;
  for(const row of [card,detail]){
    assert.equal(row.make,'Fiat');assert.equal(row.model,'500 X');
    assert.equal(row.year,2023);assert.equal(row.engineCc,1248);assert.equal(row.powerHp,95);assert.equal(row.mileageKm,99000);
    assert.equal(row.sourcePrice,input.sourcePrice);assert.equal(row.sourceCurrency,input.sourceCurrency);assert(europeLocalOfferGuard(row));
  }
  assert.equal(card.totalRub,detail.totalRub);
  assert.equal(page.items.find((row:any)=>row.id===unknown.id)!.make,'Other');
  const state=(await initializeLocalEuropeReader())!;
  const saved=JSON.parse(String(state.offer.get(input.id)!.full_json));
  assert.equal(saved.make,'Other');assert.equal(saved.model,'Other');
  assert.equal(saved.sourceTitle,input.sourceTitle);assert.equal(saved.totalRub,input.totalRub);
  assert.deepEqual({storage,network},{storage:0,network:0});
});
