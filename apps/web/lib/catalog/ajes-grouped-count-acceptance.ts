/** Disabled until the fixed one-request observation has passed against the
 * accepted runtime. Enabling it requires a reviewed release with that receipt. */
export const AJES_GROUPED_COUNT_ACCEPTANCE:Readonly<{enabled:boolean;observationReceiptSha256:string|null}>=Object.freeze({
 enabled:false,
 observationReceiptSha256:null,
});
export function ajesGroupedCountEnabled():boolean {
 return AJES_GROUPED_COUNT_ACCEPTANCE.enabled&&/^[a-f0-9]{64}$/.test(AJES_GROUPED_COUNT_ACCEPTANCE.observationReceiptSha256??'');
}
