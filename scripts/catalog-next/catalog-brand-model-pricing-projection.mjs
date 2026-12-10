import {createHash} from 'node:crypto';

// Three reviewed query-discovery edits only. Restoring them must reproduce
// every byte of 4f, including row keys, receipt creation and prepared pricing.
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('catalog_brand_model_pricing_'+code);};
export const CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS=Object.freeze(['scripts/catalog-next/korea-query-semantics.mjs']);
export const CATALOG_BRAND_MODEL_PRICING_BASELINE="5bce0c19ab94854606134d0b3e949c62ad03fffc550edfb055527c6b685e5d1b";
const edits=Object.freeze([{"before":"import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';\n","after":"import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';\nimport {koreaModelDiscoveryAliases} from '../../apps/web/lib/catalog/korea-model-discovery.ts';\n"},{"before":"function api(receipt) {\n  const modelCache = new Map();\n","after":"function api(receipt) {\n  const modelCache = new Map();\n  // Resolve the documented Korean badge against actual saved model pairs.\n  // The receipt, index terms, vehicle identities and prepared prices stay intact.\n  const modelAliases = receipt.modelPairs.flatMap(pair => {\n    const aliases = koreaModelDiscoveryAliases('korea', pair.make, pair.model);\n    return aliases.length ? [{pair, aliases}] : [];\n  });\n"},{"before":"          terms = matchingCatalogModelPairs(receipt.modelPairs, receipt.models, params.model, makes)\n            .map(pair => koreaModelTerm(pair.make, pair.model));\n","after":"          const selected = new Set(split(params.model).map(lower));\n          const aliasPairs = modelAliases.filter(({pair, aliases}) => (!makes.length || makes.some(make => lower(make) === lower(pair.make)))\n            && aliases.some(name => selected.has(lower(name)))).map(({pair}) => pair);\n          // Only the explicit base pair gains this alias. A request for Pride\n          // must not expand to a distinct Rio X-Line through prefix matching.\n          terms = [...new Set([...matchingCatalogModelPairs(receipt.modelPairs, receipt.models, params.model, makes), ...aliasPairs]\n            .map(pair => koreaModelTerm(pair.make, pair.model)))];\n"}].map(Object.freeze));
export const CATALOG_BRAND_MODEL_PROJECTION_SHA256=hash(JSON.stringify(edits));

function replaceOnce(text,from,to){
 need(typeof from==='string'&&from.length>0&&typeof to==='string'&&to.length>0&&text.split(from).length===2,'edit_occurrence');
 return text.replace(from,()=>to);
}
export function catalogBrandModelPricingProjectionRecords(rows){
 return CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS.map(path=>({path,beforeSha256:CATALOG_BRAND_MODEL_PRICING_BASELINE,
  afterSha256:rows.find(row=>row.path===path)?.afterSha256??'0'.repeat(64),projectionSha256:CATALOG_BRAND_MODEL_PROJECTION_SHA256}));
}
export function restoreCatalogBrandModelPricingFile(filename,raw){
 need(CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS.includes(filename),'path');
 const bytes=Buffer.isBuffer(raw)?raw:Buffer.from(raw),text=bytes.toString('utf8');
 need(Buffer.from(text).equals(bytes),'utf8');
 const restored=[...edits].reverse().reduce((value,edit)=>replaceOnce(value,edit.after,edit.before),text);
 need(hash(restored)===CATALOG_BRAND_MODEL_PRICING_BASELINE,'restored_bytes');
 need(edits.reduce((value,edit)=>replaceOnce(value,edit.before,edit.after),restored)===text,'round_trip');
 return Buffer.from(restored);
}
