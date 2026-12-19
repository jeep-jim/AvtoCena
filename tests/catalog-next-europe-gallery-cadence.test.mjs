import test from 'node:test';
import assert from 'node:assert/strict';
import {europeGalleryDecision} from '../scripts/catalog-next/europe-cadence.mjs';

test('one backfill, daily offers thereafter, pending publication first',()=>{
  const check=(sourceObservedAt,now,intent,event='push')=>europeGalleryDecision({event,accepted:{current:{sourceObservedAt}},now,intent});
  const old='2026-12-18T15:16:16Z', fresh='2026-12-19T10:15:00Z';
  for(const event of ['schedule','workflow_run'])assert.equal(check(old,fresh,null,event).due,false);
  assert.equal(check(old,fresh).reason,'power_backfill');
  assert.equal(check(old,fresh,{status:'prepared'}).reason,'reconcile_intent');
  assert.equal(check(fresh,'2026-12-20T10:14:59Z').due,false);
  assert.equal(check(fresh,'2026-12-20T10:15:00Z').reason,'gallery_due');
  assert.equal(check(fresh,'2026-12-21T10:15:00Z').reason,'source_due');
  assert.throws(()=>check(fresh,old),/observation/);
});
