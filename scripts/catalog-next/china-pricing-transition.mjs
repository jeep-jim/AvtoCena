export const oldPricing='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
export const newPricing='6fa4eff28a0143accb49bfd952c598d452a54c58';
export const newWeb='ece80d7832ce36461d229fd60c7016eb18a77031';
export function compatibleSource(g,plan) {
  return !!g && g.runtimeSha===g.pricingRuntimeSha && (g.runtimeSha===plan.runtimeSha ||
    (plan.market==='china' && plan.runtimeSha===newPricing && g.runtimeSha===oldPricing && g.invoiceWeb===newWeb));
}
export function invoicePlan(g,base) {
  if (!g || base.market!=='china' || base.runtimeSha!==oldPricing) return base;
  if (g.runtimeSha!==newPricing && !(g.runtimeSha===oldPricing && g.invoiceWeb===newWeb)) return base;
  return {...base,runtimeSha:newPricing,runtimeTree:'4ee0e97014c5f1e94836dbd0089db4d3e2efd8e7',runtimeDiffSha256:'627970de08a15f3d3d4f114e55fa959397acda52e5c10d78fa9e658cc1f47862'};
}

export function verifyInvoiceCheckout(git,plan){
 const check=invoicePlan({runtimeSha:newPricing},{market:'china',runtimeSha:oldPricing});
 if(plan.market!=='china'||plan.runtimeSha!==newPricing||plan.runtimeTree!==check.runtimeTree||
    plan.runtimeDiffSha256!==check.runtimeDiffSha256||git(['rev-parse','HEAD']).trim()!==newPricing||
    git(['rev-parse','HEAD^{tree}']).trim()!==check.runtimeTree) throw Error('china_invoice_checkout');
 git(['diff','--quiet','--no-ext-diff','HEAD','--']);
 return {runtimeSha:newPricing,runtimeTree:check.runtimeTree,runtimeDiffSha256:check.runtimeDiffSha256};
}
