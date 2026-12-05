import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyEuropeRefusalMarkers, EUROPE_REFUSAL_MARKER_LIMITS } from '../scripts/catalog-next/europe-refusal-markers.mjs';

const PRIVATE = 'private-canary-550e8400';
const classify = (body = '', headers = {}, status = 403) => classifyEuropeRefusalMarkers({
  bytes: typeof body === 'string' ? Buffer.from(body) : body,
  headers: new Headers(headers), status,
});
const markerKeys = ['datadome', 'perimeterxHuman', 'cloudflare', 'akamai', 'imperva', 'challenge', 'captcha', 'javascriptRequired', 'forbidden'];
function assertPrivate(result) {
  assert.deepEqual(Object.keys(result), ['classification', 'markers', 'bodyPrefixTruncated', 'bodyUtf8Valid', 'headersIncomplete', 'causeEstablished', 'accountBlockEstablished']);
  assert.deepEqual(Object.keys(result.markers), markerKeys);
  assert.ok(markerKeys.every(key => typeof result.markers[key] === 'boolean'));
  assert.equal(result.causeEstablished, false); assert.equal(result.accountBlockEstablished, false);
  assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.markers));
  const output = JSON.stringify(result);
  for (const token of [PRIVATE, '203.0.113.7', 'example.invalid', '<html', '<script', 'set-cookie', 'cf_clearance', 'Reference #']) {
    assert.equal(output.includes(token), false);
  }
}

test('distinctive body markers identify each vendor without assigning the reason for a refusal', async t => {
  const cases = [
    ['datadome', 'datadome_marker', '<script src="https://ct.captcha-delivery.com/c.js"></script>Please enable JS and disable any ad blocker'],
    ['datadome', 'datadome_marker', '<script>window.ddjskey="key"</script>'],
    ['perimeterxHuman', 'perimeterx_human_marker', '<script>window._pxAppId="PXapp"</script><div id="_pxCaptcha"></div>'],
    ['perimeterxHuman', 'perimeterx_human_marker', '<script src="https://client.px-cdn.net/PXapp/main.min.js"></script>HUMAN Security'],
    ['cloudflare', 'cloudflare_marker', '<script>window._cf_chl_opt={}</script><script src="/cdn-cgi/challenge-platform/h/g/orchestrate/chl_page/v1"></script>'],
    ['akamai', 'akamai_marker', '<h1>Access Denied</h1>Reference #18.example https://errors.edgesuite.net/reference'],
    ['imperva', 'imperva_marker', '<iframe src="/_Incapsula_Resource?incident=example"></iframe>'],
  ];
  for (const [marker, classification, body] of cases) await t.test(body.slice(0, 50), () => {
    const result = classify(`${body}<html>${PRIVATE} https://example.invalid/${PRIVATE} 203.0.113.7</html>`);
    assert.equal(result.classification, classification); assert.equal(result.markers[marker], true);
    assert.equal(result.markers.forbidden, true); assertPrivate(result);
  });
});

test('fixed response header markers work independently of the body and never return values', () => {
  const cases = [
    [{ 'x-datadome': PRIVATE }, 'datadome'], [{ 'x-datadome-cid': PRIVATE }, 'datadome'],
    [{ 'x-dd-b': PRIVATE }, 'datadome'], [{ 'x-px-blocking': '1' }, 'perimeterxHuman'],
    [{ 'x-px-response': PRIVATE }, 'perimeterxHuman'], [{ server: 'Cloudflare' }, 'cloudflare'],
    [{ 'cf-ray': PRIVATE }, 'cloudflare'], [{ 'cf-mitigated': 'challenge' }, 'cloudflare'],
    [{ server: 'AkamaiGHost' }, 'akamai'], [{ 'x-iinfo': PRIVATE }, 'imperva'],
    [{ 'x-cdn': 'Imperva' }, 'imperva'],
  ];
  for (const [headers, marker] of cases) {
    const result = classify('', { ...headers, 'set-cookie': `cf_clearance=${PRIVATE}`, location: `https://example.invalid/${PRIVATE}` });
    assert.equal(result.markers[marker], true); assertPrivate(result);
  }
  const edge = classify('', { server: 'Cloudflare' }, 200);
  assert.equal(edge.markers.challenge, false); assert.equal(edge.markers.forbidden, false);
  assert.equal(edge.classification, 'cloudflare_marker');
});

test('captcha, JavaScript requirement, challenge and generic refusal remain separate evidence', () => {
  const cases = [
    ['Please solve the CAPTCHA', 'captcha_marker', 'captcha'],
    ['Please enable JS and disable any ad blocker', 'javascript_required_marker', 'javascriptRequired'],
    ['JavaScript is required to continue.', 'javascript_required_marker', 'javascriptRequired'],
    ['Verify that you are human', 'challenge_marker', 'challenge'],
    ['Permission denied', 'generic_forbidden', 'forbidden'],
    ['Your request was received.', 'unrecognized', null],
  ];
  for (const [body, classification, marker] of cases) {
    const result = classify(body, {}, 200);
    assert.equal(result.classification, classification);
    if (marker) assert.equal(result.markers[marker], true);
    assert.ok(['datadome', 'perimeterxHuman', 'cloudflare', 'akamai', 'imperva'].every(key => !result.markers[key]));
    assertPrivate(result);
  }
  assert.equal(classify('', {}, 403).classification, 'generic_forbidden');
  assert.equal(classify('', {}, 429).classification, 'unrecognized');
});

test('mixed vendor evidence stays explicit and bare human/product words do not identify protection', () => {
  const mixed = classify('<script src="https://ct.captcha-delivery.com/c.js"></script>', { server: 'cloudflare' });
  assert.equal(mixed.classification, 'multiple_vendor_markers');
  assert.equal(mixed.markers.datadome, true); assert.equal(mixed.markers.cloudflare, true); assertPrivate(mixed);
  const plain = classify('A human sells a car. The price is 30000. Normal JavaScript file.', { server: 'nginx' }, 200);
  assert.equal(plain.classification, 'unrecognized'); assert.ok(Object.values(plain.markers).every(value => value === false));
});

test('the helper scans only its bounded byte prefix, preserves input and reports partial/invalid encoding', () => {
  const limit = EUROPE_REFUSAL_MARKER_LIMITS.bodyBytes;
  const bytes = Buffer.concat([Buffer.alloc(limit, 32), Buffer.from('DataDome CAPTCHA ' + PRIVATE)]);
  const copy = Buffer.from(bytes);
  const after = classify(bytes, {}, 200);
  assert.equal(after.bodyPrefixTruncated, true); assert.equal(after.classification, 'unrecognized'); assert.deepEqual(bytes, copy);
  const before = classify(Buffer.concat([Buffer.from('DataDome'), Buffer.alloc(limit, 32)]));
  assert.equal(before.bodyPrefixTruncated, true); assert.equal(before.markers.datadome, true);
  const invalid = classify(Buffer.concat([Buffer.from('Please enable JS'), Buffer.from([255, 254])]));
  assert.equal(invalid.bodyUtf8Valid, false); assert.equal(invalid.classification, 'javascript_required_marker'); assertPrivate(invalid);
  assert.equal(classify(Buffer.alloc(0)).bodyUtf8Valid, true);
});

test('unknown headers and cookies are never inspected; header read failures and oversized values disclose nothing', () => {
  const names = [];
  const result = classifyEuropeRefusalMarkers({ bytes: Buffer.from('Access Denied'), status: 403, headers: {
    get(name) {
      names.push(name);
      assert.ok(!['location', 'set-cookie', 'authorization', 'cookie', 'x-request-id'].includes(name));
      if (name === 'server') return PRIVATE.repeat(EUROPE_REFUSAL_MARKER_LIMITS.headerCharacters);
      if (name === 'x-datadome') throw Error(PRIVATE);
      if (name === 'x-px-response') return { toString() { throw Error(PRIVATE); } };
      return null;
    },
    *entries() { throw Error(PRIVATE); },
  } });
  assert.equal(names.length, 10); assert.equal(result.headersIncomplete, true);
  assert.equal(result.classification, 'generic_forbidden'); assertPrivate(result);
  assert.equal(classifyEuropeRefusalMarkers({ bytes: Buffer.alloc(0) }).headersIncomplete, false);
});

test('HTML and scripts are inert, no I/O occurs and invalid inputs use constant errors', () => {
  const previous = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => { calls++; throw Error(PRIVATE); };
  try {
    const result = classify(`<script>fetch('https://example.invalid/${PRIVATE}')</script>`);
    assert.equal(calls, 0); assert.equal(result.classification, 'generic_forbidden'); assertPrivate(result);
    assert.throws(() => classifyEuropeRefusalMarkers({ bytes: PRIVATE }), /^Error: europe_refusal_markers_bytes$/);
    assert.throws(() => classifyEuropeRefusalMarkers({ bytes: Buffer.alloc(0), status: PRIVATE }), /^Error: europe_refusal_markers_status$/);
  } finally { globalThis.fetch = previous; }
});
