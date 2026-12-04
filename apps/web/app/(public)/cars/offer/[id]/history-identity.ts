type HistoryOffer = {
  market?: string;
  sourceId?: string;
  sourceOfferId?: string;
  operational?: Record<string, unknown>;
};

/** Bind saved Auto API reports to the real Encar listing, never an AJ alias. */
export function koreaHistoryIdentity(offer: HistoryOffer, offerId: string, retro: boolean) {
  if (retro || offer.market !== 'korea' || offer.sourceId !== 'encar_direct'
    || offer.operational?.provider !== 'auto_api_encar'
    || !/^[a-f0-9]{24}$/.test(offerId) || !/^\d{6,10}$/.test(offer.sourceOfferId || '')) return undefined;
  return {offerId, lot: offer.sourceOfferId!};
}
