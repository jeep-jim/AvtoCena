/** Browser-specific selection policy for an immutable, city-priced Europe detail.
 * The explicit city in the catalog URL is authoritative until the visitor
 * intentionally edits it. Global localStorage must not silently replace it. */
export function isPreparedEuropeDetailCity(prepared: boolean, market: string | null | undefined, requestedCity: string | null | undefined): boolean {
  return prepared === true && market === 'europe' && typeof requestedCity === 'string' && requestedCity.trim().length > 0;
}
/** Seed the editor from the same explicit city as the accepted prepared price.
 * This is presentation only: the preserved quote/total is never recalculated. */
export function preparedEuropeDetailPresentation({
  prepared, market, requestedCity, draft, preliminaryPricing = false, deliveryQuoteStatus,
}: {
  prepared: boolean; market: string | null | undefined; requestedCity: string | null | undefined;
  draft: Record<string, string>; preliminaryPricing?: boolean; deliveryQuoteStatus?: string;
}) {
  const pinnedCity = isPreparedEuropeDetailCity(prepared, market, requestedCity);
  const includesDelivery = pinnedCity && deliveryQuoteStatus === 'estimated';
  return {
    pinnedCity,
    initialDraft: pinnedCity ? {...draft, deliveryCity: requestedCity!.trim()} : draft,
    priceLabel: preliminaryPricing
      ? (includesDelivery ? 'Предварительно под ключ' : 'Предварительно от')
      : (includesDelivery ? 'Стоимость под ключ' : 'Ориентир без доставки'),
  };
}

export function europeDetailCityStoragePolicy({
  pinnedPreparedCity = false, initialScenario = false, localCitySelection = false,
  canSave = false, localCityEdited = false,
}: {
  pinnedPreparedCity?: boolean; initialScenario?: boolean; localCitySelection?: boolean;
  canSave?: boolean; localCityEdited?: boolean;
}) {
  const privateCity = pinnedPreparedCity || initialScenario ||
    ((localCitySelection || canSave) && localCityEdited);
  return {
    syncStored: !privateCity,
    syncStoredOnMount: !initialScenario && !pinnedPreparedCity,
    persistSelection: !localCitySelection && !canSave && !initialScenario && !pinnedPreparedCity,
  };
}
