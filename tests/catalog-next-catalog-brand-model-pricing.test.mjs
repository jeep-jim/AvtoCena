import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CATALOG_BRAND_MODEL_PRICING_BASELINE,CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS,
 restoreCatalogBrandModelPricingFile} from '../scripts/catalog-next/catalog-brand-model-pricing-projection.mjs';
import {CATALOG_BRAND_MODEL_REVIEWED_FILES} from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
const file='scripts/catalog-next/korea-query-semantics.mjs',hash=raw=>createHash('sha256').update(raw).digest('hex');

// Independently reconstruct the accepted 4f request compiler from the retained
// controller body. Both the parent and native successor must match whole-file
// reviewed hashes before any inverse projection assertions run.
async function source(){
 let before=await fs.readFile(new URL('../'+file,import.meta.url),'utf8');
 before=before.replace("import {matchesCatalogModel} from '../../apps/web/lib/catalog/model-filter.ts';",
  "import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';")
  .replace("import {vehicleKnowledgeCompact} from '../../apps/web/lib/catalog/vehicle-knowledge.ts';\n",'');
 const start=before.indexOf('// Same ranking and exact-match preference'),end=before.indexOf('function api(receipt) {',start);
 assert(start>=0&&end>start);before=before.slice(0,start)+before.slice(end);
 const from=before.indexOf('          const queries = split(params.model), candidates = '),to=before.indexOf('            .map(pair => ',from);
 assert(from>=0&&to>from);before=before.slice(0,from)+'          terms = matchingCatalogModelPairs(receipt.modelPairs, receipt.models, params.model, makes)\n'+before.slice(to);
 assert.equal(hash(before),CATALOG_BRAND_MODEL_PRICING_BASELINE);
 let after=before.replace("import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';\n",
  "import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';\nimport {koreaModelDiscoveryAliases} from '../../apps/web/lib/catalog/korea-model-discovery.ts';\n");
 after=after.replace('  const modelCache = new Map();\n',`  const modelCache = new Map();
  // Resolve the documented Korean badge against actual saved model pairs.
  // The receipt, index terms, vehicle identities and prepared prices stay intact.
  const modelAliases = receipt.modelPairs.flatMap(pair => {
    const aliases = koreaModelDiscoveryAliases('korea', pair.make, pair.model);
    return aliases.length ? [{pair, aliases}] : [];
  });
`);
 after=after.replace('          terms = matchingCatalogModelPairs(receipt.modelPairs, receipt.models, params.model, makes)\n            .map(pair => koreaModelTerm(pair.make, pair.model));\n',`          const selected = new Set(split(params.model).map(lower));
          const aliasPairs = modelAliases.filter(({pair, aliases}) => (!makes.length || makes.some(make => lower(make) === lower(pair.make)))
            && aliases.some(name => selected.has(lower(name)))).map(({pair}) => pair);
          // Only the explicit base pair gains this alias. A request for Pride
          // must not expand to a distinct Rio X-Line through prefix matching.
          terms = [...new Set([...matchingCatalogModelPairs(receipt.modelPairs, receipt.models, params.model, makes), ...aliasPairs]
            .map(pair => koreaModelTerm(pair.make, pair.model)))];
`);
 assert.equal(hash(after),CATALOG_BRAND_MODEL_REVIEWED_FILES.find(row=>row.path===file).afterSha256);
 return {before,after};
}

test('the three literal inverse edits restore every accepted4f byte, without broad pricing exceptions',async()=>{
 assert.deepEqual(CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS,[file]);
 const {before,after}=await source();assert.equal(restoreCatalogBrandModelPricingFile(file,after).toString(),before);
 assert.throws(()=>restoreCatalogBrandModelPricingFile('scripts/catalog-next/query-semantics.mjs',after),/pricing_path/);
 const rowBuilder=after.match(/export function (build\w*RowKeys)\(/)?.[1];assert(rowBuilder);
 for(const value of [after.replace(rowBuilder,rowBuilder+'Changed'),after+'\n// additional payload\n',
  after.replace('new Set(split(params.model).map(lower))','new Set(split(params.model))'),
  after+"import {koreaModelDiscoveryAliases} from '../../apps/web/lib/catalog/korea-model-discovery.ts';\n",before])
  assert.throws(()=>restoreCatalogBrandModelPricingFile(file,value),/pricing_(restored_bytes|edit_occurrence)/);
 assert.throws(()=>restoreCatalogBrandModelPricingFile(file,Buffer.concat([Buffer.from(after),Buffer.from([255])])),/pricing_utf8/);
});
