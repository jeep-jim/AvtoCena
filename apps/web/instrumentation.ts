export async function register() {
  // The release image contains the digest only. Restore before any reader
  // can memoize a calculation index without its private chassis directory.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV === 'production' && process.env.AVTOCENA_RELEASE_SHA) {
    const {ensureSharedChassis} = await import('./lib/encyclopedia/shared-chassis-startup');
    await ensureSharedChassis();
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.CATALOG_GEORGIA_LOCAL_ROOT) {
    const {initializeLocalGeorgiaReader} = await import('./lib/catalog/georgia-local-reader');
    try { await initializeLocalGeorgiaReader(); }
    catch { console.error(JSON.stringify({event:'georgia_local_unavailable',phase:'startup'})); }
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.CATALOG_GREEN_LOCAL_ROOT) {
    const {initializeLocalGreenReader} = await import('./lib/catalog/green-local-reader');
    try { await initializeLocalGreenReader(); }
    catch { console.error(JSON.stringify({event:'green_local_unavailable',phase:'startup'})); }
  }

  if (process.env.NEXT_RUNTIME === 'nodejs' && (process.env.CATALOG_CHINA_LOCAL_GENERATION_DIR || process.env.CATALOG_CHINA_LOCAL_MANIFEST_SHA256 || process.env.CATALOG_CHINA_LOCAL_RUNTIME_SHA)) {
    const {initializeLocalChinaReader} = await import('./lib/catalog/china-local-reader');
    try { await initializeLocalChinaReader(); }
    catch { console.error(JSON.stringify({event: 'china_local_unavailable', phase: 'startup'})); }
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.CATALOG_EUROPE_LOCAL_ROOT) {
    const {initializeLocalEuropeReader} = await import('./lib/catalog/europe-local-reader');
    try { await initializeLocalEuropeReader(); }
    catch { console.error(JSON.stringify({event:'europe_local_unavailable',phase:'startup'})); }
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.CATALOG_UAE_LOCAL_ROOT) {
    const {initializeLocalUaeReader} = await import('./lib/catalog/uae-local-reader');
    try { await initializeLocalUaeReader(); }
    catch { console.error(JSON.stringify({event:'uae_local_unavailable',phase:'startup'})); }
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.CATALOG_KOREA_LOCAL_ROOT) {
    const {initializeLocalKoreaReader} = await import('./lib/catalog/korea-local-reader');
    try { await initializeLocalKoreaReader(); }
    catch { console.error(JSON.stringify({event:'korea_local_unavailable',phase:'startup'})); }
  }
}
