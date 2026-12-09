const BASE = 'https://api2.auto-api.com/api/v3/mobilede/';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Fixed origin, no redirects, and no upstream bodies/URLs in errors or logs. */
export function autoApiMobiledeClient({apiKey, fetchImpl = fetch, sleep = delay, deadline = Infinity, requestDelayMs = 0, retryRateLimit = true, platform = "mobilede"}) {
  if (platform !== 'mobilede') throw Error('auto_api_invalid_platform');
  const base = BASE;
  apiKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!apiKey || /\s/.test(apiKey)) throw Error('auto_api_key_missing_or_invalid');
  if (!Number.isSafeInteger(requestDelayMs) || requestDelayMs < 0 || requestDelayMs > 60000) throw Error('auto_api_invalid_request_delay');
  if (typeof retryRateLimit !== 'boolean') throw Error('auto_api_invalid_rate_limit_policy');
  const pause = async ms => {
    if (Date.now() + ms >= deadline) throw Error('auto_api_time_budget');
    if (ms > 0) await sleep(ms);
  };
  return async (endpoint, params = {}) => {
    if (endpoint !== 'offers') throw Error('auto_api_invalid_endpoint');
    const url = new URL(endpoint, base);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    url.searchParams.set('api_key', apiKey);
    for (let attempt = 0; attempt < 4; attempt++) {
      await pause(requestDelayMs);
      if (Date.now() >= deadline) throw Error('auto_api_time_budget');
      let response;
      try {
        response = await fetchImpl(url, {redirect:'error', headers:{accept:'application/json'},
          signal: AbortSignal.timeout(Math.min(30000, Math.max(1, deadline-Date.now())))});
      } catch {
        if (attempt === 3) throw Error('auto_api_transport_failed');
        await sleep(1000 * 2 ** attempt); continue;
      }
      if (response.ok) {
        try { return await response.json(); } catch {
          // A truncated/invalid success body must retry the SAME request, not
          // abandon hours of pagination or advance past unreceived records.
          // Four attempts and the shared deadline still fail closed.
          if (attempt === 3) throw Error('auto_api_invalid_json');
          await sleep(1000 * 2 ** attempt); continue;
        }
      }
      // A refusal is final. Do not retry with alternate identities or routes.
      if (((response.status === 429 && retryRateLimit) || response.status >= 500) && attempt < 3) {
        const header = response.headers.get('retry-after');
        const seconds = header && /^\d+(?:\.\d+)?$/.test(header) ? Number(header) : NaN;
        const retryAfter = Number.isFinite(seconds) ? seconds * 1000 : header ? Date.parse(header) - Date.now() : 0;
        await response.body?.cancel();
        // Respect the provider's full Retry-After instead of retrying early at
        // 30 seconds. Without a hint, allow a rate limit time to cool down.
        await pause(Math.max((response.status === 429 ? 30000 : 1000) * 2 ** attempt, Number.isFinite(retryAfter) ? retryAfter : 0));
        continue;
      }
      await response.body?.cancel();
      throw Error(`auto_api_http_${response.status}`);
    }
  };
}

export function autoApiPage(payload, currentPage) {
  if (!Array.isArray(payload?.result) || !payload.meta || payload.meta.page !== currentPage
    || !Object.hasOwn(payload.meta, 'next_page')) throw Error('auto_api_invalid_page');
  const next = payload.meta.next_page;
  if (next !== null && (!Number.isSafeInteger(next) || next <= currentPage || !payload.result.length)) throw Error('auto_api_invalid_next_page');
  return {items: payload.result, next};
}
