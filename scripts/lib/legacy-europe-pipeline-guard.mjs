// Europe is being moved to its independent saved-source pipeline. Restoring
// the owner's source switch must not restart a legacy collector or publisher.
// This guard has no IO and leaves saved catalog reads and other markets alone.
export function assertLegacyEuropePipelineAllowed(value) {
  const markets = Array.isArray(value) ? value : String(value ?? '').split(',');
  if (markets.some(market => String(market).trim().toLowerCase() === 'europe'))
    throw new Error('legacy_europe_pipeline_requires_independent_path');
}
