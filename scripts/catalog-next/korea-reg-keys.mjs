// One independent market authority. A Korea capability can never address a
// legacy catalog pointer, another market, settings or encyclopedia for writes.
export const KOREA_REG_ROOT = 'catalog/market-rebuild/v1/korea/';
export const KOREA_REG_GENERATION_FILES = Object.freeze([
  'GENERATION.json','details.sqlite','query.sqlite','reports.sqlite',
  'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json',
  'DISPOSITIONS.ndjson','RUNTIME_CONTEXT.json','SOURCE.json',
  'korea-market.json','editorial.json','exchange-rates.json','encyclopedia.json','management-knowledge.json',
]);
const need = (v,c) => { if (!v) throw Error('korea_storage_' + c); };
export function koreaObjectKey(key) {
  need(typeof key === 'string' && key.startsWith(KOREA_REG_ROOT), 'key');
  const tail = key.slice(KOREA_REG_ROOT.length);
  if (/^(?:accepted|intent|lease|gc-queue)\.json$/.test(tail)) return key;
  if (/^gc\/(?:queue\.json|(?:tasks|plans|completions)\/[a-f0-9]{64}\.json)$/.test(tail)) return key;
  if (/^runs\/[1-9]\d{0,19}\/[1-9]\d{0,5}\/source\/(?:start\.json|complete\.json|(?:pages|page-receipts)\/[1-9]\d*\.json)$/.test(tail)) return key;
  if (/^runs\/[1-9]\d{0,19}\/[1-9]\d{0,5}\/source\/(?:PACKED_COMPLETE\.json|packed\/(?:0|[1-9]\d*)\.(?:bin|gz))$/.test(tail)) return key;
  const match = /^runs\/[1-9]\d{0,19}\/[1-9]\d{0,5}\/generation\/(complete\.json|files\/([^/]+)\/[0-9]+-[a-f0-9]{64})$/.exec(tail);
  need(match && (match[1] === 'complete.json' || KOREA_REG_GENERATION_FILES.includes(match[2])), 'key');
  return key;
}
export function koreaObjectPrefix(prefix) {
  need(typeof prefix === 'string' && prefix.startsWith(KOREA_REG_ROOT), 'prefix');
  need(/^(?:runs\/(?:[1-9]\d{0,19}\/(?:[1-9]\d{0,5}\/(?:source\/|generation\/|)?)?)?)?$/.test(prefix.slice(KOREA_REG_ROOT.length)), 'prefix');
  return prefix;
}
export function koreaImmutableKey(key) {
  koreaObjectKey(key);
  need(key.startsWith(KOREA_REG_ROOT + 'runs/'), 'immutable_key');
  return key;
}
