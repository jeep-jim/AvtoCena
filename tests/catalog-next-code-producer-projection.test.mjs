import {projectJapanSuccessorDailyRelease} from './helpers/japan-successor-daily-release-projection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {projectAcceptedChinaProducer} from './helpers/europe-daily-release-projection.mjs';
const source=projectJapanSuccessorDailyRelease(readFileSync(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8'));
const sha=v=>createHash('sha256').update(v).digest('hex');

test('the producer compatibility bridge projects onto the exact previously reviewed daily installer',()=>{
 const projected=projectAcceptedChinaProducer(source);
 const prior='153954bc509e11a1f6bf241e9f13205e7284d003ff4f001f21a34de63a470f22';
 assert.equal(sha(projected),prior);
 assert.equal(projectAcceptedChinaProducer(projected),projected);
 for(const part of ['import {JAPAN_NATIONAL_RUNTIME,japanNationalCodeProducerPassed}',
   'const national = codeUpdate && servingPlan.runtimeSha', 'national ? japanNationalCodeProducerPassed',
   '(!national || imageReceipt.pricingRuntimeTree === pricingPlan.runtimeTree)']){
   assert.ok(source.includes(part));
   assert.throws(()=>projectAcceptedChinaProducer(source.replace(part,'other')),/must match exactly/);
 }
 assert.throws(()=>projectAcceptedChinaProducer(source+source),/must match exactly/);
 assert.notEqual(sha(projectAcceptedChinaProducer(source+'\n')),prior);
});
