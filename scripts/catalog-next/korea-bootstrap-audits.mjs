// Immutable identities observed by the two completed read-only bootstrap
// audits. This module has no state, storage, provider or publication capability.
export const KOREA_REJECTED_BOOTSTRAP=Object.freeze({
  generationId:'gen_korea_47286666889_1',
  manifestSha256:'ad5139b4adcdfab5c19992be8feda79a6447cc24ccfd402d7d02539248abd61e',
});
export const KOREA_REJECTED_SELLER_BOOTSTRAP=Object.freeze({
  generationId:'gen_korea_47326853981_1',
  manifestSha256:'62facbed91747ae5c061c63bb9fcd7eaa851fc15ef7f9be78e756fea90af81e2',
});
export const KOREA_BOOTSTRAP_PRICE_AUDIT=Object.freeze({
  runId:'47295054792',metricsSha256:'78e557f055a87675c73c36cef01a9df09d83b3d16d1ea819eb100f611a21f259',
  sourceRunId:'47272826473',sourceAttempt:'1',sourceProducerSha:'889dc15f294f1cfa438892f1a012339bd9a7f4d5',
  sourceReceiptSha256:'0680609432e43b2abb811b3bd1df6bb39b05b7267259097f873f43761c4cd042',
  archiveReceiptSha256:'7de2d568ae777f4300b007eb49203ff786fb1a239303e69ab4ea980a84792d01',
  sourceObservedAt:'2026-12-04T06:30:04.800Z',sourceRows:120880,rows:120876,affectedRows:1,
  runtimeSha:'a2305966a5144be2aa3410a3826520bc63b785d4',
});
export const KOREA_BOOTSTRAP_SELLER_AUDIT=Object.freeze({
  runId:'47364849066',
  observationSha256:'ffeaf7cb3ce65c25439746ba72a7e09ddfb947766bb5eb399e0d4fc5491ce587',
  reportSha256:'53f36a48c38efa8fe6c69f6b216a8d4b4b4175fe7163a2d54f22364a1149c9fb',
  affectedRows:13438,estimatedRows:11028,needsCustomsDataRows:2410,
});
const owners=Object.freeze({
  [KOREA_REJECTED_BOOTSTRAP.generationId]:Object.freeze({runId:'47286666889',attempt:'1',revision:'535b27298a0f155db7bafb6bba410fb3467e8101'}),
  [KOREA_REJECTED_SELLER_BOOTSTRAP.generationId]:Object.freeze({runId:'47326853981',attempt:'1',revision:'cf0d013602ccb329b7aef58e7a600ff2f0fe5e89'}),
});
export function matchesKoreaAuditedBootstrap(reference,expected){
  const owner=owners[expected?.generationId],audit=KOREA_BOOTSTRAP_PRICE_AUDIT;
  return !!owner&&reference?.generationId===expected.generationId&&reference.manifestSha256===expected.manifestSha256
    &&reference.owner&&Object.keys(reference.owner).length===3&&Object.keys(owner).every(key=>reference.owner[key]===owner[key])
    &&reference.sourceRoot===`catalog/market-rebuild/v1/korea/runs/${audit.sourceRunId}/${audit.sourceAttempt}/source/`
    &&reference.sourceReceiptSha256===audit.sourceReceiptSha256&&reference.sourceObservedAt===audit.sourceObservedAt
    &&reference.runtimeSha===audit.runtimeSha;
}
export const isKoreaAuditedSellerBootstrapLineage=(candidate,predecessor)=>
  matchesKoreaAuditedBootstrap(candidate,KOREA_REJECTED_SELLER_BOOTSTRAP)
  &&matchesKoreaAuditedBootstrap(predecessor,KOREA_REJECTED_BOOTSTRAP);
