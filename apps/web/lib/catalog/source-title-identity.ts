import {canonicalCatalogBrand, isCatalogBrandPlaceholder} from './brands';

type ModelName = {make: string; model: string; aliases?: readonly string[]; makeAliases?: readonly string[]};
type OfferIdentity = {make?: unknown; model?: unknown; sourceTitle?: unknown; operational?: {sourceTitle?: unknown}};
type ResolvedIdentity = {make: string; model: string};
const clean = (value: unknown) => typeof value === 'string' ? value.normalize('NFKC').replace(/\s+/g, ' ').trim() : '';
const key = (value: unknown) => clean(value).toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]/gu, '');
// Only the same spelling separators accepted by namePattern may disappear.
// A plus (Prius+), ampersand or other model punctuation is part of identity.
const modelKey = (value: unknown) => clean(value).toLocaleLowerCase('en-US').replace(/[\s._-]+/gu, '');
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Spaces and hyphens in a directory name may be omitted by the seller (500 X /
// 500X, Mercedes-Benz / Mercedes Benz). The final boundary still distinguishes
// 500 from 500X, and 500X from an unknown 500XX. No fuzzy/model-number inference.
const namePattern = (value: string) => value.split(/[\s._-]+/u).map(escape).join('[\\s._-]*');
const prefix = (value: string) => new RegExp('^' + namePattern(value) + '(?=$|[^\\p{L}\\p{N}])', 'iu');
const modelPrefix = (value: string) => new RegExp('^' + namePattern(value) + '(?!\\s*\\+)(?=$|\\s|[,:·(\\[])', 'iu');
const placeholderPrefix = /^(?:UEBRIGE\s*\(SIEHE\s+TYP\)|OTHER(?:S)?|UNKNOWN|UNBEKANNT|SONSTIGE(?:S)?|ПРОЧИЕ|ПРОЧЕЕ|ДРУГОЕ|ДРУГИЕ|НЕИЗВЕСТНО)(?:\s*[:·,;-]\s*|\s+|$)/iu;

export function needsSourceTitleIdentity(offer: OfferIdentity) {
  return isCatalogBrandPlaceholder(clean(offer.make)) || isCatalogBrandPlaceholder(clean(offer.model));
}

/** Pure, missing-only identity recovery from a saved listing title and an
 * explicitly supplied model directory. No photo, URL, description, mechanical
 * specification, mutable knowledge lookup or network request is evidence here. */
export function createSourceTitleIdentityResolver(models: readonly ModelName[], acceptedPairs: readonly ResolvedIdentity[] = []) {
  // In the immutable Europe cut the display name is 500X, but the bundled
  // directory spells it 500 X. Only reuse a unique spelling for the SAME key.
  // A listing in the inventory does not qualify an arbitrary name as a model.
  const spellings = new Map<string, Set<string>>();
  for (const pair of acceptedPairs) {
    const make = canonicalCatalogBrand(clean(pair.make)), model = clean(pair.model);
    if (isCatalogBrandPlaceholder(make) || isCatalogBrandPlaceholder(model)) continue;
    const k = key(make) + ':' + modelKey(model);
    if (!spellings.has(k)) spellings.set(k, new Set());
    spellings.get(k)!.add(model);
  }
  // Verified directory supplement for the missing Fiat family. The accepted
  // market uses Doblo; the manufacturer also spells it Doblò. No technical
  // attributes are supplied by this spelling entry.
  const directory = models.some(row => key(row.make) === 'fiat') &&
    !models.some(row => key(row.make) === 'fiat' && /^dobl[oò]$/iu.test(clean(row.model)))
      ? [...models, {make:'Fiat',model:'Doblo',aliases:['Doblò'],makeAliases:[]}] : models;
  const brands = new Map<string, {make: string; names: Map<string, RegExp>; models: Array<{model: string; names: string[]}>}>();
  for (const row of directory) {
    const make = canonicalCatalogBrand(clean(row.make)), model = clean(row.model);
    if (isCatalogBrandPlaceholder(make) || isCatalogBrandPlaceholder(model)) continue;
    const identity = key(make);
    let brand = brands.get(identity);
    if (!brand) {brand = {make, names: new Map(), models: []}; brands.set(identity, brand);}
    for (const name of [make, clean(row.make), ...(row.makeAliases || []).map(clean)]) {
      if (name && name.length <= 80 && !isCatalogBrandPlaceholder(name)) brand.names.set(name, prefix(name));
    }
    const names = [...new Set([model, ...(row.aliases || []).map(clean)])]
      .filter(name => name && name.length <= 100 && !isCatalogBrandPlaceholder(name));
    const labels = spellings.get(identity + ':' + modelKey(model));
    brand.models.push({model: labels?.size === 1 ? [...labels][0] : model, names});
  }
  const modelPatterns = new Map<string, Array<{model: string; names: string[]; patterns: RegExp[]}>>();
  const inTitle = (raw: string): ResolvedIdentity | null => {
    let title = clean(raw);
    if (!title || title.length > 2000) return null;
    // Only a literal placeholder prefix may precede the make. Advertising or a
    // comparison mentioning another car must not create a vehicle identity.
    for (let count = 0; count < 3 && placeholderPrefix.test(title); count++) title = title.replace(placeholderPrefix, '').trim();
    if (/(?:^|[^\p{L}\p{N}])(?:versus|oder|or|vs|или)(?=$|[^\p{L}\p{N}])|[\/;]/iu.test(title)) return null;
    const candidates: Array<ResolvedIdentity & {length: number}> = [];
    for (const [brandKey, brand] of brands) {
      let makeLength = 0;
      for (const pattern of brand.names.values()) makeLength = Math.max(makeLength, pattern.exec(title)?.[0].length || 0);
      if (!makeLength) continue;
      let rest = title.slice(makeLength).replace(/^[\s:·,_-]+/u, '');
      // Europe may prepend the make to a title already beginning with it.
      // Consume one exact repeat only, never an intervening word or brand.
      if (rest.slice(0, makeLength).toLowerCase() === title.slice(0, makeLength).toLowerCase()
        && rest[makeLength] === ' ') {
        rest = rest.slice(makeLength).trimStart();
      }
      let patterns = modelPatterns.get(brandKey);
      if (!patterns) {
        patterns = brand.models.map(row => ({...row, patterns: row.names.map(modelPrefix)}));
        modelPatterns.set(brandKey, patterns);
      }
      for (const row of patterns) for (const pattern of row.patterns) {
        const matched = pattern.exec(rest);
        if (matched) candidates.push({make: brand.make, model: row.model, length: makeLength + matched[0].length});
      }
    }
    if (!candidates.length) return null;
    const longest = Math.max(...candidates.map(row => row.length));
    const unique = new Map(candidates.filter(row => row.length === longest)
      .map(({make, model}) => [key(make) + ':' + modelKey(model), {make, model}]));
    return unique.size === 1 ? [...unique.values()][0] : null;
  };
  return (offer: OfferIdentity): ResolvedIdentity | null => {
    if (!needsSourceTitleIdentity(offer)) return null;
    const make = clean(offer.make), model = clean(offer.model);
    const titles = [...new Set([clean(offer.sourceTitle), clean(offer.operational?.sourceTitle)].filter(Boolean))];
    const candidates = titles.map(inTitle).filter((row): row is ResolvedIdentity => row !== null);
    const unique = new Map(candidates.map(row => [key(row.make) + ':' + modelKey(row.model), row]));
    if (unique.size !== 1) return null;
    const resolved = [...unique.values()][0];
    // Filled source/editorial values win, including a model that contradicts
    // this title. A partial repair must not combine two different vehicles.
    if (!isCatalogBrandPlaceholder(make) && key(canonicalCatalogBrand(make)) !== key(resolved.make)) return null;
    if (!isCatalogBrandPlaceholder(model) && modelKey(model) !== modelKey(resolved.model)) return null;
    return {make: isCatalogBrandPlaceholder(make) ? resolved.make : make,
      model: isCatalogBrandPlaceholder(model) ? resolved.model : model};
  };
}
