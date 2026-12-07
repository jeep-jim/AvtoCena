/** URLSearchParams already decodes query values once. Older shared catalog
 * links sometimes encoded a complete multi-selection before handing it to
 * URLSearchParams, leaving encoded separators in the restored value.
 *
 * Only known list fields with an encoded separator enter this compatibility
 * path. Ordinary names containing a literal "%20", scalar values, path
 * segments and private cursor/token values are left alone. The caller still
 * validates every resulting value with its existing finite/SQL-safe grammar.
 */
const pipeFields = new Set(['model', 'chassis', 'color', 'fuel', 'transmission', 'drive', 'auctionGrade', 'body', 'bodyType', 'salePeriod']);
const commaFields = new Set(['make', 'brand', 'sort']);
const encodedPipe = /%(?:25)*7c/i;
const encodedComma = /%(?:25)*2c/i;
const encodedBrandSeparator = /%(?:25)*(?:7c|2c)/i;
const MAX_LEGACY_ENCODING_DEPTH = 4;

export const CATALOG_CHASSIS_SELECTION_LIMIT = 20;
/** Exact source codes use the existing supplier name alphabet. Reject empty
 * members and overlong lists before deduplication; never turn malformed input
 * into an unfiltered request. Sorting gives an OR selection one cache/cursor
 * identity irrespective of the order in which its checkboxes were selected. */
export function catalogChassisSelections(value: unknown): string[] | null {
  if (typeof value !== 'string') return null;
  const parts = value.split('|').map(code => code.trim().toUpperCase());
  if (parts.length > CATALOG_CHASSIS_SELECTION_LIMIT
    || parts.some(code => !/^[\p{L}\p{N} .+()&/-]{1,80}$/u.test(code))) return null;
  return [...new Set(parts)].sort();
}

function separator(key: string): '|' | ',' | undefined {
  return pipeFields.has(key) ? '|' : commaFields.has(key) ? ',' : undefined;
}

export function normalizeCatalogFilterValue(key: string, value: string): string {
  const delimiter = separator(key);
  if (!delimiter) return value;
  const brand = key === 'make' || key === 'brand';
  const canonical = (text: string) => brand ? text.replaceAll('|', ',')
    : key === 'chassis' ? catalogChassisSelections(text)?.join('|') ?? text : text;
  const encoded = brand ? encodedBrandSeparator : delimiter === '|' ? encodedPipe : encodedComma;
  if (!encoded.test(value)) return canonical(value);
  let decoded = value;
  try {
    for (let depth = 0; depth < MAX_LEGACY_ENCODING_DEPTH && encoded.test(decoded); depth++) {
      decoded = decodeURIComponent(decoded);
    }
  } catch {
    return value;
  }
  // Do not partially decode malformed or excessive nesting: repeated calls
  // must be idempotent and must not progressively loosen input validation.
  return encoded.test(decoded) ? value : canonical(decoded);
}

/** Normalize Japan query state before source, local filter and cursor binding.
 * Repeated categorical parameters have the same OR semantics as the picker.
 * All other values retain their original shape and validation rules.
 */
export function normalizeJapanCatalogParams<T extends Record<string, unknown>>(params: T): T {
  if (params.stock === 'green') return params;
  if (params.market !== undefined && params.market !== null && params.market !== '' && params.market !== 'japan') return params;
  let normalized: Record<string, unknown> | undefined;
  for (const [key, value] of Object.entries(params)) {
    const delimiter = separator(key);
    if (!delimiter) continue;
    const text = typeof value === 'string' ? value
      : Array.isArray(value) && value.every(item => typeof item === 'string') ? value.join(delimiter) : undefined;
    if (text === undefined) continue;
    const next = normalizeCatalogFilterValue(key, text);
    if (next !== value) (normalized ??= {...params})[key] = next;
  }
  return (normalized ?? params) as T;
}

/** Japan API parity with App Router's repeated categorical search parameters.
 * Scalar and private parameters retain Object.fromEntries' existing behavior.
 */
export function japanCatalogSearchParams(search: URLSearchParams): Record<string, string> {
  const params = Object.fromEntries(search);
  if (params.market !== 'japan' || params.stock === 'green') return params;
  for (const key of [...pipeFields, ...commaFields]) {
    const values = search.getAll(key);
    if (values.length > 1) params[key] = values.join(separator(key));
  }
  return normalizeJapanCatalogParams(params);
}
