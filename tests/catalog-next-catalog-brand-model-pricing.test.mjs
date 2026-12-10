// Controlled byte comparisons only; the separate actual Git verifier checks
// the full retained source/projection chain before these comparisons in release.
import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG_RAIL_PRICING_ORIGINALS,CATALOG_RAIL_PROJECTED_PRICING_PATHS,
 verifyCatalogRailProtectedPricingBytes} from '../scripts/catalog-next/catalog-rail-code-scope.mjs';
import {plan,retained} from './helpers/catalog-rail-fixture.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';

test('rail-only child admits no pricing exception and requires every retained protected file byte-for-byte',async()=>{
 assert.deepEqual(CATALOG_RAIL_PROJECTED_PRICING_PATHS,[]);
 const files=Object.keys(CATALOG_RAIL_PRICING_ORIGINALS),calls=[];
 const protectedPath=file=>CHINA_PROTECTED_PRICING_PATHS.some(prefix=>file===prefix||file.startsWith(prefix+'/'));
 assert(protectedPath('scripts/catalog-next/korea-query-semantics.mjs'));
 assert.deepEqual(plan.runtimeFiles.filter(protectedPath),[],'the exact child changes no protected pricing path');
 assert(files.length>1);
 const reader=changed=>async args=>{
  assert.equal(args.length,2);assert.equal(args[0],'show');calls.push(args[1]);
  const [revision,...parts]=args[1].split(':'),file=parts.join(':');
  assert([plan.runtimeSha,plan.retainedRuntime].includes(revision));assert(files.includes(file));
  return Buffer.from(file+(revision===plan.runtimeSha&&file===changed?' altered':' retained'));
 };
 assert.equal(await verifyCatalogRailProtectedPricingBytes({git:reader(null),plan}),true);
 assert.deepEqual(calls,files.flatMap(file=>[plan.runtimeSha+':'+file,plan.retainedRuntime+':'+file]));
 for(const changed of [files[0],files.at(-1)])
  await assert.rejects(()=>verifyCatalogRailProtectedPricingBytes({git:reader(changed),plan}),/pricing_bytes/);
 let attempted=false;
 await assert.rejects(()=>verifyCatalogRailProtectedPricingBytes({git:async()=>{attempted=true;},plan:retained}),/reviewed_release/);
 assert.equal(attempted,false);
});

import * as freight from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {plan as freightPlan,pricingProof} from './helpers/catalog-brand-model-fixture.mjs';
test('UAE alone may change and both the exact file and previous tariff are checked before installation',async()=>{
 const delta=freight.UAE_FREIGHT_CHANGE;
 assert.deepEqual(freight.CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS,['apps/web/lib/catalog/market-logistics.ts']);
 assert.deepEqual(freightPlan.runtimeFiles,['apps/web/components/catalog/InlineOfferParameters.tsx','apps/web/components/catalog/vehicle-age-display.ts','apps/web/components/crm/settings/CalculationEnginePreview.tsx','apps/web/lib/catalog/market-logistics.ts','tests/market-logistics-usd.test.ts','tests/vehicle-age-display.test.ts']);
 assert.equal(delta.market,'uae');assert.equal(delta.currency,'USD');
 assert.equal(delta.beforeUsd,3000);assert.equal(delta.afterUsd,4000);
 assert.equal(freight.catalogBrandModelPricingProofPassed(pricingProof(),freightPlan),true);
 for(const bad of [{market:'europe'},{beforeUsd:2000},{afterUsd:3999},{extra:1},{currency:'AED'}]){
   const sample=structuredClone(pricingProof());Object.assign(sample.europeLocalPricingProjection.uaeFreight,bad);
   assert.equal(freight.catalogBrandModelPricingProofPassed(sample,freightPlan),false);
 }
 const before=Buffer.from('  uae: 3_000,');
 const git=async ([op,ref])=>ref.startsWith(freightPlan.runtimeSha+':')?Buffer.from('  uae: 4_000,'):before;
 await assert.rejects(()=>freight.verifyCatalogBrandModelProtectedPricingBytes({git,plan:freightPlan}),/uae_freight_bytes/);
});
