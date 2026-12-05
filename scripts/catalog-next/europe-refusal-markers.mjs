/** A finite, read-only description of response markers. A vendor marker only
 * identifies text/header evidence; it does not prove who refused the request,
 * why it was refused, or that an account/IP was blocked. No challenge is run.
 *
 * Input is an already received Uint8Array plus an optional Headers-like object
 * with get(name): string|null. Only the fixed names below are read; cookies,
 * request IDs and body fragments are never returned. No network or storage I/O.
 */
export const EUROPE_REFUSAL_MARKER_LIMITS = Object.freeze({ bodyBytes: 65536, headerCharacters: 4096 });

const HEADER_NAMES = Object.freeze([
  'server', 'x-datadome', 'x-datadome-cid', 'x-dd-b', 'x-px-blocking', 'x-px-response',
  'cf-mitigated', 'cf-ray', 'x-iinfo', 'x-cdn',
]);

function readHeaders(headers) {
  const values = Object.create(null);
  let incomplete = false;
  if (headers == null) return { values, incomplete };
  for (const name of HEADER_NAMES) {
    try {
      const value = headers.get(name);
      if (value == null) continue;
      if (typeof value !== 'string') { incomplete = true; continue; }
      if (value.length > EUROPE_REFUSAL_MARKER_LIMITS.headerCharacters) { incomplete = true; continue; }
      values[name] = value.trim().toLowerCase();
    } catch { incomplete = true; }
  }
  return { values, incomplete };
}

/** The output has a fixed shape and contains no caller-controlled strings. An
 * absent marker is not evidence of absence, especially for a truncated body. */
export function classifyEuropeRefusalMarkers({ bytes, headers, status } = {}) {
  if (!(bytes instanceof Uint8Array)) throw Error('europe_refusal_markers_bytes');
  if (status !== undefined && (!Number.isInteger(status) || status < 100 || status > 599)) {
    throw Error('europe_refusal_markers_status');
  }
  const prefix = bytes.subarray(0, EUROPE_REFUSAL_MARKER_LIMITS.bodyBytes);
  let body, bodyUtf8Valid = true;
  try { body = new TextDecoder('utf-8', { fatal: true }).decode(prefix); }
  catch {
    bodyUtf8Valid = false;
    // Valid ASCII markers may still be present beside a damaged/truncated byte.
    body = new TextDecoder('utf-8').decode(prefix);
  }
  const { values: h, incomplete: headersIncomplete } = readHeaders(headers);
  const present = name => typeof h[name] === 'string' && h[name].length > 0;
  const server = h.server || '';
  const captcha = /\bcaptcha\b|\b(?:hcaptcha|recaptcha|g-recaptcha)\b|_pxCaptcha\b|captcha-delivery\.com/i.test(body);
  const javascriptRequired = /(?:enable|allow|turn on)\s+(?:your\s+)?(?:javascript|java script|js)\b|\b(?:javascript|js)\s+(?:is\s+)?(?:required|disabled|not enabled)\b/i.test(body);
  const markers = Object.freeze({
    datadome: present('x-datadome') || present('x-datadome-cid') || present('x-dd-b')
      || server === 'datadome' || /\bdatadome\b|captcha-delivery\.com\b|\bdatadome\.co\b|\bddjskey\b/i.test(body),
    perimeterxHuman: present('x-px-blocking') || present('x-px-response')
      || /^(?:perimeterx|human security)$/.test(server)
      || /\bperimeterx\b|\b(?:px-cdn\.net|perimeterx\.net|humansecurity\.com)\b|_px(?:AppId|Captcha|JsClientSrc)\b|\bHUMAN\s+Security\b/i.test(body),
    cloudflare: server === 'cloudflare' || present('cf-ray') || h['cf-mitigated'] === 'challenge'
      || /\bcloudflare\b|cf-chl-|_cf_chl_opt\b|\/cdn-cgi\/challenge-platform\//i.test(body),
    akamai: /^(?:akamai|akamaighost|akamainetstorage)$/.test(server)
      || /\bakamai\b|\bAkamaiGHost\b|errors\.edgesuite\.net\b/i.test(body),
    imperva: present('x-iinfo') || /^(?:imperva|incapsula)$/.test(h['x-cdn'] || '')
      || /^(?:imperva|incapsula)$/.test(server)
      || /\b(?:imperva|incapsula)\b|\/_Incapsula_Resource\b/i.test(body),
    challenge: captcha || javascriptRequired || h['cf-mitigated'] === 'challenge'
      || /cf-chl-|_cf_chl_opt\b|\/cdn-cgi\/challenge-platform\/|verify (?:that )?you are (?:a )?human|checking (?:your )?browser|browser verification|security check|pardon our interruption|\b(?:browser|security|managed|interactive)[ _-]+challenge\b/i.test(body),
    captcha,
    javascriptRequired,
    forbidden: status === 401 || status === 403
      || /\b(?:access[ _-]+denied|permission[ _-]+denied|forbidden|unauthori[sz]ed|not[ _-]+authori[sz]ed|request[ _-]+(?:blocked|rejected))\b/i.test(body),
  });
  const vendors = [
    ['datadome', 'datadome_marker'], ['perimeterxHuman', 'perimeterx_human_marker'],
    ['cloudflare', 'cloudflare_marker'], ['akamai', 'akamai_marker'], ['imperva', 'imperva_marker'],
  ].filter(([key]) => markers[key]);
  const classification = vendors.length > 1 ? 'multiple_vendor_markers' : vendors.length === 1 ? vendors[0][1]
    : captcha ? 'captcha_marker' : javascriptRequired ? 'javascript_required_marker'
      : markers.challenge ? 'challenge_marker' : markers.forbidden ? 'generic_forbidden' : 'unrecognized';
  return Object.freeze({
    classification, markers,
    bodyPrefixTruncated: bytes.byteLength > prefix.byteLength,
    bodyUtf8Valid, headersIncomplete,
    causeEstablished: false, accountBlockEstablished: false,
  });
}
