import * as freight from './catalog-brand-model-freight-scope.mjs';
import * as preview from './catalog-brand-model-awd-code-scope.mjs';
export * from './catalog-brand-model-freight-scope.mjs';

// Both releases require the full 20-case rail suite. Source & pricing
// validators remain specific to their respective exact commits.
export const isCatalogBrandModelProfile=plan=>freight.isCatalogBrandModelProfile(plan)||preview.isCatalogAwdProfile(plan);
export const catalogBrandModelReceipt=value=>freight.catalogBrandModelReceipt(value)||preview.catalogAwdReceipt(value);
export const brandModelSourceProof=plan=>preview.isCatalogAwdProfile(plan)?preview.CATALOG_AWD_EXACT_SOURCE_PROOF:freight.CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF;
export const checkedCatalogBrandModelAcceptedPredecessor=current=>
  current?.runtimeSha===preview.CATALOG_AWD_RETAINED_RUNTIME
    ?preview.checkedCatalogAwdAcceptedPredecessor(current)
    :freight.checkedCatalogBrandModelAcceptedPredecessor(current);
