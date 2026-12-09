import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS,EUROPE_MODEL_SEARCH_PRICING_BASELINES,
  europeModelSearchPricingProjectionRecords,restoreEuropeModelSearchPricingFile}
  from '../scripts/catalog-next/europe-model-search-pricing-projection.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');

// Construct a request-only fixture independently from the frozen inverse
// replacement recipe. The baseline controller files retain the accepted d507
// bodies; a changed baseline must receive a new reviewed fixture, not a new hash.
function candidate(before,file){
  let after=before.replace("import {matchesCatalogModel} from '../../apps/web/lib/catalog/model-filter.ts';",
    "import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';");
  if(file.endsWith('/green-query-index.mjs'))return after.replace(
    'receipt.modelPairs.filter(row=>matchesCatalogModel(row.model,params.model,row.make))',
    "matchingCatalogModelPairs(receipt.modelPairs,[],params.model,params.make?String(params.make).split(','):[])");
  after=after.replace("import {vehicleKnowledgeCompact} from '../../apps/web/lib/catalog/vehicle-knowledge.ts';\n",'');
  const start=after.indexOf('// Same ranking and exact-match preference'),end=after.indexOf(
    file.endsWith('/georgia-query-index.mjs')?'function semanticsApi(receipt) {':'function api(receipt) {',start);
  assert(start>=0&&end>start);after=after.slice(0,start)+after.slice(end);
  const queryStart=after.indexOf('          const queries = split(params.model), candidates = '),queryEnd=after.indexOf('            .map(pair => ',queryStart);
  assert(queryStart>=0&&queryEnd>queryStart);
  return after.slice(0,queryStart)+'          terms = matchingCatalogModelPairs(receipt.modelPairs, receipt.models, params.model, makes)\n'+after.slice(queryEnd);
}

test('only six exact request compilers and one exact editorial snapshot read have projections',()=>{
  assert.deepEqual(EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS,[
    'apps/web/lib/catalog/editorial.ts',
    'scripts/catalog-next/europe-query-semantics.mjs','scripts/catalog-next/georgia-query-index.mjs',
    'scripts/catalog-next/green-query-index.mjs','scripts/catalog-next/korea-query-semantics.mjs',
    'scripts/catalog-next/query-semantics.mjs','scripts/catalog-next/uae-query-semantics.mjs']);
  assert.throws(()=>restoreEuropeModelSearchPricingFile('apps/web/lib/catalog/saved-offer-calculation.ts',Buffer.from('unchanged')),/pricing_path/);
  const records=europeModelSearchPricingProjectionRecords([]);
  assert.deepEqual(records.map(row=>row.path),EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS);
  for(const row of records){
    assert.equal(row.beforeSha256,EUROPE_MODEL_SEARCH_PRICING_BASELINES[row.path]);
    assert.equal(row.afterSha256,'0'.repeat(64));assert.match(row.projectionSha256,/^[a-f0-9]{64}$/);
  }
});

for(const file of EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS.filter(file=>file.startsWith('scripts/')))test(file+' retains every non-request byte',async()=>{
  // The controller tree carries the accepted Korea clone rather than the
  // native China module. Its three market spellings reconstruct the exact
  // reviewed China bytes, which remain independently hash-bound below.
  const before=file==='scripts/catalog-next/query-semantics.mjs'
    ?Buffer.from((await fs.readFile(new URL('../scripts/catalog-next/korea-query-semantics.mjs',import.meta.url),'utf8'))
      .replaceAll('korea','china').replaceAll('Korea','China').replaceAll('KOREA','CHINA'))
    :await fs.readFile(new URL('../'+file,import.meta.url));
  assert.equal(hash(before),EUROPE_MODEL_SEARCH_PRICING_BASELINES[file]);
  const after=candidate(before.toString('utf8'),file);
  assert.equal(restoreEuropeModelSearchPricingFile(file,after).equals(before),true);
  // SQL/row identity, trailing payload and duplicate imports are outside the
  // reviewed edit allowance even though the model matcher itself is valid.
  const rowBuilder=after.match(/export function (build\w*RowKeys|buildRowKeys)\(/)?.[1];assert(rowBuilder);
  for(const changed of [after.replace(rowBuilder,rowBuilder+'Changed'),after+'\n// extra payload\n',
    after+"import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';\n"])
    assert.throws(()=>restoreEuropeModelSearchPricingFile(file,changed),/pricing_(restored_bytes|edit_occurrence)/);
  assert.throws(()=>restoreEuropeModelSearchPricingFile(file,before),/pricing_edit_occurrence/);
  assert.throws(()=>restoreEuropeModelSearchPricingFile(file,Buffer.concat([Buffer.from(after),Buffer.from([255])])),/pricing_utf8/);
});

test('editorial snapshot projection preserves fresh reads, identity, price invalidation and write/CAS bytes',async()=>{
  const file='apps/web/lib/catalog/editorial.ts';
  // The controller retains the older body without the two accepted prepared
  // guards. Reconstruct those exact historical additions independently and
  // require the complete accepted-file hash before exercising the new edit.
  let before=await fs.readFile(new URL('../'+file,import.meta.url),'utf8');
  before="import {georgiaPreparedOfferGuard} from './georgia-prepared-guard';\n"+
    "import {greenPreparedOfferGuard} from './green-prepared-guard';\n"+before;
  for(const name of ['applyCatalogEditorial','applyCatalogEditorialSpecifications']){
    const signature=`export function ${name}<T extends Identity>(offer:T,index=context.getStore()):T{\n`;
    assert.equal(before.split(signature).length,2);
    before=before.replace(signature,signature+' const prepared=(greenPreparedOfferGuard(offer)||georgiaPreparedOfferGuard(offer));if(prepared){prepared();return offer;}\n');
  }
  assert.equal(hash(before),EUROPE_MODEL_SEARCH_PRICING_BASELINES[file]);
  const oldRead='export const readCatalogEditorial=()=>reads.get(path,()=>readDataJson(path,empty));';
  const newRead='export const readCatalogEditorial=()=>context.getStore()?Promise.resolve(context.getStore()!):reads.get(path,()=>readDataJson(path,empty));';
  assert.equal(before.split(oldRead).length,2);
  const after=before.replace(oldRead,newRead);
  assert.equal(restoreEuropeModelSearchPricingFile(file,after).toString('utf8'),before);
  const mutations=[
    ['readCatalogEditorialFresh=()=>readDataJson(path,empty)','readCatalogEditorialFresh=()=>readCatalogEditorial()'],
    ['(previous?.version||null)!==input.version','false'],
    ['sourcePrice:price.amount','sourcePrice:price.amount*2'],
    ['offer.sourceId!==entry.sourceId','false'],
    ['if(prepared){prepared();return offer;}','if(prepared){return offer;}'],
    ['ttlMs:5_000','ttlMs:50_000'],
  ];
  for(const [from,to] of mutations){
    assert(after.includes(from));
    assert.throws(()=>restoreEuropeModelSearchPricingFile(file,after.replace(from,to)),/pricing_restored_bytes/,from);
  }
  for(const raw of [before,after+'\n// unrelated payload\n',after+'\n'+newRead+'\n'])
    assert.throws(()=>restoreEuropeModelSearchPricingFile(file,raw),/pricing_(restored_bytes|edit_occurrence)/);
  assert.throws(()=>restoreEuropeModelSearchPricingFile(file,Buffer.concat([Buffer.from(after),Buffer.from([255])])),/pricing_utf8/);
});
