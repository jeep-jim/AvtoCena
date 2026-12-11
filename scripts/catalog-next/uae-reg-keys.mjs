// One independent market authority. A Uae capability can never address a
// legacy catalog pointer, another market, settings or encyclopedia for writes.
export const UAE_REG_ROOT = 'catalog/market-rebuild/v1/uae/';
export const UAE_REG_GENERATION_FILES = Object.freeze([
  'GENERATION.json','details.sqlite','query.sqlite',
  'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json',
  'DISPOSITIONS.ndjson','RUNTIME_CONTEXT.json','SOURCE.json',
  'uae-market.json','editorial.json','exchange-rates.json','encyclopedia.json','management-knowledge.json',
]);
const need = (v,c) => { if (!v) throw Error('uae_storage_' + c); };
export function uaeObjectKey(key) {
  need(typeof key === 'string' && key.startsWith(UAE_REG_ROOT), 'key');
  const tail = key.slice(UAE_REG_ROOT.length);
  if (/^(?:accepted|intent|lease|gc-queue)\.json$/.test(tail)) return key;
  if (/^gc\/(?:queue\.json|(?:tasks|plans|completions)\/[a-f0-9]{64}\.json)$/.test(tail)) return key;
  if (/^runs\/[1-9]\d{0,19}\/[1-9]\d{0,5}\/source\/(?:start\.json|complete\.json|(?:pages|page-receipts)\/[1-9]\d*\.json)$/.test(tail)) return key;
  if (/^runs\/[1-9]\d{0,19}\/[1-9]\d{0,5}\/source\/(?:PACKED_COMPLETE\.json|packed\/(?:0|[1-9]\d*)\.(?:bin|gz))$/.test(tail)) return key;
  const match = /^runs\/[1-9]\d{0,19}\/[1-9]\d{0,5}\/generation\/(complete\.json|files\/([^/]+)\/[0-9]+-[a-f0-9]{64})$/.exec(tail);
  need(match && (match[1] === 'complete.json' || UAE_REG_GENERATION_FILES.includes(match[2])), 'key');
  return key;
}
export function uaeObjectPrefix(prefix) {
  need(typeof prefix === 'string' && prefix.startsWith(UAE_REG_ROOT), 'prefix');
  need(/^(?:runs\/(?:[1-9]\d{0,19}\/(?:[1-9]\d{0,5}\/(?:source\/|generation\/|)?)?)?)?$/.test(prefix.slice(UAE_REG_ROOT.length)), 'prefix');
  return prefix;
}
export function uaeImmutableKey(key) {
  uaeObjectKey(key);
  need(key.startsWith(UAE_REG_ROOT + 'runs/'), 'immutable_key');
  return key;
}
