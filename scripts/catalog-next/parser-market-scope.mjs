/** Independent authorities for the two owner-requested parser markets.
 * This module grants no authority over legacy catalogs or accepted neighbours. */
export const PARSER_MARKETS = Object.freeze(['green','georgia']);
export const PARSER_GENERATION_FILES = Object.freeze([
  'GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json',
  'FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson',
  'RUNTIME_CONTEXT.json','SOURCE.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz',
  'PRESENTATION.json','GALLERY_SOURCE.ndjson','RETAINED_GALLERY_SOURCE.ndjson','FIELD_ENRICHMENT.json',
  'GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson',
]);
const ROUTES = Object.freeze({green:['green-stock','green-calculator','green-payment-rate'],
  georgia:['myauto-list','myauto-detail','autopapa-list','autopapa-detail','retained-myauto']});
const GEORGIA_PROVIDERS = Object.freeze({autopapa_georgia_open:['autopapa-list','autopapa-detail'],myauto_georgia_list:['myauto-list','myauto-detail']});
const positive = value => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
const need = (value,code) => {if (!value) throw Error('parser_market_scope_' + code);};

export function parserMarketScope(market) {
  need(PARSER_MARKETS.includes(market),'market');
  const root = 'catalog/market-rebuild/v1/' + market + '/';
  function key(value) {
    need(typeof value === 'string' && value.startsWith(root),'key');
    const tail = value.slice(root.length);
    if (/^(?:accepted|intent|lease|gc-queue)\.json$/.test(tail)
      || /^gc\/(?:queue\.json|(?:tasks|plans|completions|source-inventories)\/[a-f0-9]{64}\.json)$/.test(tail)) return value;
    const run = /^runs\/([^/]+)\/([^/]+)\/(source|generation)\/(.+)$/.exec(tail);
    need(run && positive(run[1]) && positive(run[2]),'key');
    if (run[3] === 'source') {
      let sourceTail=run[4],routes=ROUTES[market];
      if(sourceTail.startsWith('providers/')){
        const provider=/^providers\/([a-z_]+)\/(.+)$/.exec(sourceTail);
        need(market==='georgia'&&provider&&Object.hasOwn(GEORGIA_PROVIDERS,provider[1]),'key');
        sourceTail=provider[2];routes=GEORGIA_PROVIDERS[provider[1]];
      }
      if (['invocation.json','collection.json'].includes(sourceTail)) return value;
      const item = /^(raw|response-receipts)\/([a-z][a-z0-9-]*)\/([^/]+)\.(bin|json)$/.exec(sourceTail);
      need(item && routes.includes(item[2]) && positive(item[3])
        && (item[1] === 'raw' ? item[4] === 'bin' : item[4] === 'json'),'key');
    } else {
      if (run[4] === 'complete.json') return value;
      const part = /^files\/([^/]+)\/(0|[1-9]\d*)-[a-f0-9]{64}$/.exec(run[4]);
      need(part && PARSER_GENERATION_FILES.includes(part[1]) && Number.isSafeInteger(Number(part[2]))
        &&(!['RETAINED_GALLERY_SOURCE.ndjson','FIELD_ENRICHMENT.json','GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson'].includes(part[1])||market==='georgia'),'key');
    }
    return value;
  }
  function prefix(value) {
    need(typeof value === 'string' && value.startsWith(root),'prefix');
    const tail = value.slice(root.length);
    const provider=/^runs\/([1-9]\d*)\/([1-9]\d*)\/source\/providers\/([a-z_]+)\/$/.exec(tail);
    need(/^(?:runs\/(?:[1-9]\d*\/(?:[1-9]\d*\/(?:source\/|generation\/|)?)?)?)?$/.test(tail)
      ||market==='georgia'&&provider&&Object.hasOwn(GEORGIA_PROVIDERS,provider[3]),'prefix');
    for (const component of tail.split('/').filter(value => /^\d+$/.test(value))) need(positive(component),'prefix');
    return value;
  }
  function immutable(value) {key(value);need(value.startsWith(root+'runs/'),'immutable');return value;}
  function generationRoot(owner) {
    need(owner && typeof owner.runId === 'string' && positive(owner.runId)
      && typeof owner.attempt === 'string' && positive(owner.attempt)
      && /^[a-f0-9]{40}$/.test(owner.revision ?? '') && owner.revision !== '0'.repeat(40),'owner');
    return root + 'runs/' + owner.runId + '/' + owner.attempt + '/generation';
  }
  return Object.freeze({market,root,key,prefix,immutable,generationRoot});
}
