// Retire the legacy Georgia writer before the native cutover. An accepted-state
// read would leave a race between that read and a legacy manifest commit.
// Gate selected targets only; preserved neighboring rows are not new targets.
export function assertLegacyGeorgiaPublicationAllowed(value) {
  const markets = Array.isArray(value) ? value : String(value ?? '').split(',');
  if (markets.some(market => String(market).trim().toLowerCase() === 'georgia'))
    throw new Error('legacy_georgia_publication_retired');
}
