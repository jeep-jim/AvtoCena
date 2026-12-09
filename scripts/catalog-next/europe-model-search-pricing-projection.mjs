import {createHash} from 'node:crypto';

// These six exact literal edits were reviewed as request interpretation only.
// Restoring them must reproduce every byte of the accepted d507/575 file,
// including receipt creation, row keys, SQLite layout and price calculations.
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('europe_model_search_pricing_'+code);};
const modelImportBefore="import {matchesCatalogModel} from '../../apps/web/lib/catalog/model-filter.ts';\n";
const modelImportAfter="import {matchingCatalogModelPairs} from '../../apps/web/lib/catalog/model-discovery-query.ts';\n";
const candidatesBefore="// Same ranking and exact-match preference as resolveVehicleModelQuery and\n// storage.projectionModelKeys, evaluated on a captured normalized directory.\nfunction modelCandidates(models, query, makes) {\n  const requested = vehicleKnowledgeCompact(query);\n  if (!requested) return [];\n  const matches = (makes.length ? makes : [undefined]).flatMap(make => {\n    const makeRequested = vehicleKnowledgeCompact(make);\n    return models.map(model => {\n      if (makeRequested && ![model.make, ...model.makeAliases].map(vehicleKnowledgeCompact).includes(makeRequested)) return null;\n      let score = 0;\n      for (const value of [model.model, ...model.aliases]) {\n        const compact = vehicleKnowledgeCompact(value); if (!compact) continue;\n        if (compact === requested) score = Math.max(score, 100);\n        else if (compact.startsWith(requested)) score = Math.max(score, 80 - Math.min(20, compact.length - requested.length));\n        else if (compact.includes(requested)) score = Math.max(score, 60 - Math.min(20, compact.indexOf(requested)));\n      }\n      return score ? {model, score: score + Math.max(0, 11 - Number(model.popularityDecile || 10))} : null;\n    }).filter(Boolean).sort((a, b) => b.score - a.score || a.model.make.localeCompare(b.model.make, 'ru') || a.model.model.localeCompare(b.model.model, 'ru')).slice(0, 100).map(row => row.model);\n  });\n  const exact = matches.filter(model => [model.model, ...model.aliases].some(name => vehicleKnowledgeCompact(name) === requested));\n  const selected = exact.length ? exact : matches;\n  return selected.length ? selected.flatMap(model => [model.model, ...model.aliases].map(name => ({make: lower(model.make), model: name}))) : makes.map(make => ({make: lower(make), model: query}));\n}\n\n";
const compileBefore="          const queries = split(params.model), candidates = queries.flatMap(query => modelCandidates(receipt.models, query, makes));\n          terms = receipt.modelPairs.filter(pair => (!makes.length || makes.some(make => lower(make) === lower(pair.make))) &&\n            (matchesCatalogModel(pair.model, params.model, pair.make) || candidates.some(candidate => candidate.make === lower(pair.make) && matchesCatalogModel(pair.model, candidate.model, pair.make))))\n";
const compileAfter="          terms = matchingCatalogModelPairs(receipt.modelPairs, receipt.models, params.model, makes)\n";
const knowledgeBefore="import {restoreSourceModelName} from '../../apps/web/lib/catalog/source-model-name.ts';\nimport {vehicleKnowledgeCompact} from '../../apps/web/lib/catalog/vehicle-knowledge.ts';\n";
const knowledgeAfter="import {restoreSourceModelName} from '../../apps/web/lib/catalog/source-model-name.ts';\n";

const baselines=Object.freeze({"scripts/catalog-next/europe-query-semantics.mjs":"73f4dc5fc7e62e3bb3296bba1154bceccb5daadf83cb59a8f8f7194a3ee65b87","scripts/catalog-next/georgia-query-index.mjs":"0d49c591c5192b8b2e745b40dfd9652119801b9a0d831a61fcfeaae6f2b47135","scripts/catalog-next/green-query-index.mjs":"1202cfc3d63419582259ee160b18adcda8731bb8be6471b0f2d894807530b3a8","scripts/catalog-next/korea-query-semantics.mjs":"6b38106e4f11a55fecda2b891f186cd789f176256a325469748ea6157ff6c975","scripts/catalog-next/query-semantics.mjs":"b4a36c6d3ecd054d9d9db9ac7483ba5396f6865ca490435c45d7bdedced923dd","scripts/catalog-next/uae-query-semantics.mjs":"be089bf79054c27bfcc372b8ab2e33223de027bf1a549f5dd435337be2591e82"});
const rules=Object.freeze(Object.entries(baselines).map(([path,beforeSha256])=>{
  const green=path.endsWith('/green-query-index.mjs');
  const api=path.endsWith('/georgia-query-index.mjs')?'function semanticsApi(receipt) {':'function api(receipt) {';
  const edits=green?[
    {before:modelImportBefore,after:modelImportAfter},
    {before:'      if(params.model)out.modelTerms=receipt.modelPairs.filter(row=>matchesCatalogModel(row.model,params.model,row.make))\n',
     after:"      if(params.model)out.modelTerms=matchingCatalogModelPairs(receipt.modelPairs,[],params.model,params.make?String(params.make).split(','):[])\n"},
  ]:[
    {before:modelImportBefore,after:modelImportAfter},
    {before:knowledgeBefore,after:knowledgeAfter},
    {before:candidatesBefore+api,after:api},
    {before:compileBefore,after:compileAfter},
  ];
  return Object.freeze({path,beforeSha256,edits:Object.freeze(edits.map(edit=>Object.freeze(edit))),projectionSha256:hash(JSON.stringify(edits))});
}));
// The final saved-edit correction also makes the existing request-local
// editorial snapshot authoritative for reads. Its one-line projection must
// restore the complete accepted 575 file, including fresh preparation reads,
// identity checks, price invalidation, mutation/CAS and both prepared guards.
const editorialPath='apps/web/lib/catalog/editorial.ts';
const editorialBeforeSha256='cba06a05ec32022f9fc5f31e4886cccb4131033abaa56aac265568485b06f1ff';
const editorialEdits=Object.freeze([Object.freeze({
  before:'export const readCatalogEditorial=()=>reads.get(path,()=>readDataJson(path,empty));\n',
  after:'export const readCatalogEditorial=()=>context.getStore()?Promise.resolve(context.getStore()!):reads.get(path,()=>readDataJson(path,empty));\n',
})]);
const projectionRules=Object.freeze([Object.freeze({path:editorialPath,beforeSha256:editorialBeforeSha256,
  edits:editorialEdits,projectionSha256:hash(JSON.stringify(editorialEdits))}),...rules]);
export const EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS=Object.freeze(projectionRules.map(rule=>rule.path));
export const EUROPE_MODEL_SEARCH_PRICING_BASELINES=Object.freeze({[editorialPath]:editorialBeforeSha256,...baselines});

function replaceOnce(text,from,to){
  need(typeof from==='string'&&from.length>0&&typeof to==='string'&&to.length>0&&text.split(from).length===2,'edit_occurrence');
  return text.replace(from,()=>to);
}
export function europeModelSearchPricingProjectionRecords(rows){
  return projectionRules.map(rule=>({path:rule.path,beforeSha256:rule.beforeSha256,
    afterSha256:rows.find(row=>row.path===rule.path)?.afterSha256??'0'.repeat(64),projectionSha256:rule.projectionSha256}));
}
export function restoreEuropeModelSearchPricingFile(filename,raw){
  const rule=projectionRules.find(row=>row.path===filename);need(rule,'path');
  const bytes=Buffer.isBuffer(raw)?raw:Buffer.from(raw),text=bytes.toString('utf8');
  need(Buffer.from(text).equals(bytes),'utf8');
  const restored=[...rule.edits].reverse().reduce((value,edit)=>replaceOnce(value,edit.after,edit.before),text);
  need(hash(restored)===rule.beforeSha256,'restored_bytes');
  need(rule.edits.reduce((value,edit)=>replaceOnce(value,edit.before,edit.after),restored)===text,'round_trip');
  return Buffer.from(restored);
}
