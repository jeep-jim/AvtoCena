import assert from 'node:assert/strict';
import {compatibleSource,invoicePlan,oldPricing,newPricing,newWeb} from '../scripts/catalog-next/china-pricing-transition.mjs';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const base={market:'china',runtimeSha:oldPricing};
const ref={runtimeSha:oldPricing,pricingRuntimeSha:oldPricing};
assert.equal(invoicePlan(ref,base),base);
const approved={...ref,invoiceWeb:newWeb};
const target=invoicePlan(approved,base);
assert.equal(target.runtimeSha,newPricing);
assert(compatibleSource(approved,target));
assert(!compatibleSource(ref,target));
assert(!compatibleSource({...approved,pricingRuntimeSha:newPricing},target));
const fresh={runtimeSha:newPricing,pricingRuntimeSha:newPricing};
assert(compatibleSource(fresh,invoicePlan(fresh,base)));
assert(!compatibleSource(fresh,base));
const body=readFileSync('scripts/catalog-next/china-live.py','utf8');
const code=body.slice(body.indexOf('def pricing_allowed'),body.indexOf('assert pricing_allowed'));
execFileSync('python3',['-c',code+`
p=dict(runtimeSha='${oldPricing}',calculationVersion='old',generationId='active')
g=dict(runtimeSha='${newPricing}',calculationVersion='7dd8f70380df25f0437ce309e3f4158bd9838a75f13add4a2e6cccc5ff5e7c34')
args=['${newWeb}','4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','active']
assert pricing_allowed(p,g,*args)
assert pricing_allowed(g,g,*args)
assert not pricing_allowed(g,p,*args)
for i in range(3):
 bad=args.copy()
 bad[i]='stale'
 assert not pricing_allowed(p,g,*bad)
assert not pricing_allowed(p,dict(g,calculationVersion='bad'),*args)
`]);
