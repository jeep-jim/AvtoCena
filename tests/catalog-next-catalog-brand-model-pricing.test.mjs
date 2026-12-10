// Controlled byte comparisons only; the separate actual Git verifier checks
// the full retained source/projection chain before these comparisons in release.
import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG_BRAND_MODEL_PRICING_ORIGINALS,CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS,
 verifyCatalogBrandModelProtectedPricingBytes} from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {plan,retained} from './helpers/catalog-brand-model-fixture.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';

test('rail-only child admits no pricing exception and requires every retained protected file byte-for-byte',async()=>{
 assert.deepEqual(CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS,[]);
 const files=Object.keys(CATALOG_BRAND_MODEL_PRICING_ORIGINALS),calls=[];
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
 assert.equal(await verifyCatalogBrandModelProtectedPricingBytes({git:reader(null),plan}),true);
 assert.deepEqual(calls,files.flatMap(file=>[plan.runtimeSha+':'+file,plan.retainedRuntime+':'+file]));
 for(const changed of [files[0],files.at(-1)])
  await assert.rejects(()=>verifyCatalogBrandModelProtectedPricingBytes({git:reader(changed),plan}),/pricing_bytes/);
 let attempted=false;
 await assert.rejects(()=>verifyCatalogBrandModelProtectedPricingBytes({git:async()=>{attempted=true;},plan:retained}),/reviewed_release/);
 assert.equal(attempted,false);
});
