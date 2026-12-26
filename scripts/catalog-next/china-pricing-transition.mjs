export const oldPricing='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
export const newPricing='1549c1de54cdf1f3c28adf1937adc05362708c38';
export const newWeb='ece80d7832ce36461d229fd60c7016eb18a77031';
export function compatibleSource(g,plan) {
  return !!g && g.runtimeSha===g.pricingRuntimeSha && (g.runtimeSha===plan.runtimeSha ||
    (plan.market==='china' && plan.runtimeSha===newPricing && g.runtimeSha===oldPricing && g.invoiceWeb===newWeb));
}
export function invoicePlan(g,base) {
  if (!g || base.market!=='china' || base.runtimeSha!==oldPricing) return base;
  if (g.runtimeSha!==newPricing && !(g.runtimeSha===oldPricing && g.invoiceWeb===newWeb)) return base;
  return {...base,runtimeSha:newPricing,runtimeTree:'50250fe9abecddcd66c48986e8307048c15fe9a7',runtimeDiffSha256:'0e3c436e7f188dfcacdb7944fef9ad2876d8c787e146cda4493ae7fcb55a730f'};
}

export function verifyInvoiceCheckout(git,plan){
 const check=invoicePlan({runtimeSha:newPricing},{market:'china',runtimeSha:oldPricing});
 if(plan.market!=='china'||plan.runtimeSha!==newPricing||plan.runtimeTree!==check.runtimeTree||
    plan.runtimeDiffSha256!==check.runtimeDiffSha256||git(['rev-parse','HEAD']).trim()!==newPricing||
    git(['rev-parse','HEAD^{tree}']).trim()!==check.runtimeTree) throw Error('china_invoice_checkout');
 git(['diff','--quiet','--no-ext-diff','HEAD','--']);
 return {runtimeSha:newPricing,runtimeTree:check.runtimeTree,runtimeDiffSha256:check.runtimeDiffSha256};
}
