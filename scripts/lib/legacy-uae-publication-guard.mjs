// The independent UAE cycle owns publication after its accepted first generation.
// This guard has no IO and does not change other markets' existing policies.
export function assertLegacyUaePublicationAllowed(value) {
  const markets = Array.isArray(value) ? value : String(value ?? '').split(',');
  if (markets.some(market => String(market).trim().toLowerCase() === 'uae'))
    throw new Error('legacy_uae_publication_retired');
}
