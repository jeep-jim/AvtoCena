import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreparedSavedFixture,savedFixtureOffer,savedFixtureKey} from './helpers/prepared-saved-calculation-fixture';

test('January-only staff edit survives the actual save/storage/detail reload in every market and anonymous view',async t=>{
 const f=await createPreparedSavedFixture();t.after(()=>f.cleanup());
 t.mock.method(globalThis,'fetch',async()=>{f.state.network++;throw Error('external_request_forbidden');});
 const staff=f.state.user;
 for(const market of ['europe','china','korea','uae','green','georgia','japan']){
  const source=savedFixtureOffer(market);
  f.state.offer={...source,id:market==='green'?source.id:`january-${market}`,year:2023,engineCc:1248,powerHp:95,fuel:'diesel',
   ...(market==='korea'?{sourceId:'encar_direct',operational:{...source.operational,provider:'auto_api_encar'}}:{})};
  f.state.prepared=market!=='japan';f.state.user=staff;
  const original=JSON.stringify(f.state.offer);
  const draft={year:'2023',productionMonth:'1',productionDay:'',engineCc:'1248',powerHp:'95',fuel:'diesel',vehicleCategory:'M1',deliveryCity:'Новокузнецк'};
  const response=await f.post(draft,null);assert.equal(response.status,200,market);
  const saved=await response.json();assert.equal(saved.draft.productionMonth,'1',market);assert.equal(saved.draft.productionDay,'',market);
  const stored=await f.storage.readJson(savedFixtureKey(f.state.offer.id),null);
  assert.equal(stored.draft.productionMonth,'1',market);assert.equal(stored.draft.productionDay,'',market);
  for(const user of [staff,null]){
   f.state.user=user;const before={pricing:f.state.pricingCalls,writes:f.state.writes.length};
   const page=await f.render();assert.ok(page.editor,market);
   assert.equal(page.editor.savedCalculation.version,saved.version,market);
   assert.equal(page.editor.savedCalculation.draft.year,'2023',market);
   assert.equal(page.editor.savedCalculation.draft.productionMonth,'1',market);
   assert.equal(page.editor.savedCalculation.draft.productionDay,'',market);
   assert.equal(page.editor.savedCalculation.draft.engineCc,'1248',market);
   assert.equal(page.editor.savedCalculation.draft.powerHp,'95',market);
   assert.equal(page.editor.savedCalculation.draft.fuel,'diesel',market);
   assert.equal(f.state.writes.length,before.writes,market+' ordinary view does not write');
   if(f.state.prepared)assert.equal(f.state.pricingCalls,before.pricing,market+' ordinary view does not recalculate');
   if(!user){assert.equal(page.editor.canSave,false);assert.equal(page.editor.savedCalculation.savedByName,undefined);assert.equal(page.editor.savedCalculation.savedAt,undefined);}
  }
  assert.equal(JSON.stringify(f.state.offer),original,market+' generation remains immutable');
  f.state.user=staff;
  const second=await f.post({...draft,productionMonth:'2'},saved.version);assert.equal(second.status,200,market);
  assert.equal((await f.render()).editor.savedCalculation.draft.productionMonth,'2',market);
  assert.equal((await f.post(draft,saved.version)).status,409,market+' stale save stays blocked');
 }
 assert.equal(f.state.network,0);
});
