export const oldPricing='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
export const newPricing='c867fbba0115baa8b4013ad40999cc782713e62e';
export const newWeb='ece80d7832ce36461d229fd60c7016eb18a77031';
export function compatibleSource(g,plan) {
  return !!g && g.runtimeSha===g.pricingRuntimeSha && (g.runtimeSha===plan.runtimeSha ||
    (plan.market==='china' && plan.runtimeSha===newPricing && g.runtimeSha===oldPricing && g.invoiceWeb===newWeb));
}
export function invoicePlan(g,base) {
  if (!g || base.market!=='china' || base.runtimeSha!==oldPricing) return base;
  if (g.runtimeSha!==newPricing && !(g.runtimeSha===oldPricing && g.invoiceWeb===newWeb)) return base;
  return {...base,runtimeSha:newPricing,runtimeTree:'f6b3f4e53e7eec4c355e8288702115670f0bcfdf',runtimeDiffSha256:'cfd86947e3a7f34cfd1e8a04d5b5f9b31a4e7837edde3657cc118f8b26d7b5c4'};
}

export function verifyInvoiceCheckout(git,plan){
 const check=invoicePlan({runtimeSha:newPricing},{market:'china',runtimeSha:oldPricing});
 if(plan.market!=='china'||plan.runtimeSha!==newPricing||plan.runtimeTree!==check.runtimeTree||
    plan.runtimeDiffSha256!==check.runtimeDiffSha256||git(['rev-parse','HEAD']).trim()!==newPricing||
    git(['rev-parse','HEAD^{tree}']).trim()!==check.runtimeTree) throw Error('china_invoice_checkout');
 git(['diff','--quiet','--no-ext-diff','HEAD','--']);
 return {runtimeSha:newPricing,runtimeTree:check.runtimeTree,runtimeDiffSha256:check.runtimeDiffSha256};
}
