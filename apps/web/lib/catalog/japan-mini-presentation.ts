type JapanMiniCarrier = {
  id?: unknown;
  sourceId?: unknown;
  market?: unknown;
  make?: unknown;
  model?: unknown;
};

const clean = (value: unknown) => String(value || '').normalize('NFKC').replace(/\s+/g, ' ').trim();

/** AJ stores these MINI rows under the source pair BMW / MINI. Keep that
 * pair for source queries, routes and technical evidence; change only the
 * public label. A bare MINI does not establish Cooper or another model. */
export function japanMiniPresentation(offer: JapanMiniCarrier | null | undefined) {
  if (!offer || clean(offer.market).toLowerCase() !== 'japan'
    || (offer.sourceId ? offer.sourceId !== 'ajes_japan_feed'
      : !/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(String(offer.id || '')))) return null;
  const make = clean(offer.make), model = clean(offer.model);
  if (!/^BMW$/i.test(make)) return null;
  const mini = /^MINI(?:$|[\s-]+(.+))$/i.exec(model);
  if (!mini) return null;
  return {make: 'MINI', model: mini[1] || '', sourceMake: make, sourceModel: model};
}
