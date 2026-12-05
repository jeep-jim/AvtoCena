import test from 'node:test';
import assert from 'node:assert/strict';
import { describeEuropeRefusalDocument, EUROPE_REFUSAL_DOCUMENT_LIMITS as LIMITS } from '../scripts/catalog-next/europe-refusal-document.mjs';

const describe = value => describeEuropeRefusalDocument(typeof value === 'string' ? Buffer.from(value) : value);
const SECRET = 'synthetic-private-token-550e8400-e29b-41d4';
function safe(result, forbidden = []) {
  const serialized = JSON.stringify(result);
  for (const value of [SECRET, 'example.invalid', '203.0.113.7', '2001:db8', 'cf_clearance', ...forbidden]) assert.equal(serialized.includes(value), false, value);
  assert.ok((result.title?.length || 0) + result.text.length <= LIMITS.totalCharacters);
  assert.ok(Object.isFrozen(result));
}

test('keeps the actual human message and title, including noscript, without executing or retaining page code', () => {
  const result = describe(`<!doctype html><html><head><title>Sorry &amp; try again</title>
    <style>.notice{color:red} /* ${SECRET} */</style><script>fetch('https://example.invalid/${SECRET}')</script></head>
    <body><h1>We could not process your request.</h1><p>Please try again later.</p>
    <noscript>JavaScript is required to continue.</noscript><!-- ${SECRET} -->
    <script type="application/json">{"private":"${SECRET}"}</script></body></html>`);
  assert.equal(result.title, 'Sorry & try again');
  assert.equal(result.text, 'We could not process your request. Please try again later. JavaScript is required to continue.');
  assert.equal(result.inputTruncated, false); assert.equal(result.textTruncated, false); assert.equal(result.utf8Valid, true); safe(result);
});

test('never emits attribute values, hidden fields, hidden descendants, templates or inline hidden content', () => {
  const result = describe(`<h1 title="${SECRET}">Service unavailable</h1>
    <input type="hidden" value="${SECRET}"><div hidden><b>hidden private words</b></div>
    <div aria-hidden="true">another private phrase</div><span style="color:red;display:none !important">sensitive phrase</span>
    <span style="display:/**/none">hidden-short</span>
    <div style="visibility: hidden">sensitive visibility</div><span style="opacity:0">sensitive opacity</span>
    <template>template private words</template><svg><text>svg private words</text></svg>
    <textarea>${SECRET}</textarea><a href="https://example.invalid/${SECRET}" data-secret="${SECRET}">Contact support.</a>`);
  assert.equal(result.text, 'Service unavailable Contact support.');
  safe(result, ['hidden private', 'another private', 'sensitive', 'template private', 'svg private', 'hidden-short']);
});

test('redacts visible URLs, emails, IPv4, IPv6, request identifiers and long values while retaining the message', () => {
  const result = describe(`<title>403 for support@example.invalid</title><p>Request rejected. Please contact support.</p>
    <p>https://example.invalid/private?q=${SECRET} www.example.invalid bare.example.invalid/path
    /consumer/api/search?token=short mailto:support@example.invalid support@example.invalid
    203.0.113.7 203.0.113.7:443 2001:db8::7 [2001:db8::8] ::ffff:192.0.2.1 fe80::1%eth0
    IP:2001:db8::7 IP:[2001:db8::8]:443 https://[2001:db8::7]/private
    Request ID: tiny-id Reference #abc-123 Token: short-secret ${SECRET} 012345678901234567890123456789</p>
    <p>{"token":"short-secret","requestId":"tiny-id","session_id":"sess-7"}</p>`);
  assert.match(result.text, /Request rejected\. Please contact support\./);
  safe(result, ['support@', '/consumer', 'short-secret', 'tiny-id', 'sess-7', 'abc-123', '192.0.2.1', 'fe80::1', '0123456789']);
  assert.equal(result.title, '403 for [email]');
});

test('entity encoding, Unicode controls and inline elements cannot split an address or token past redaction', () => {
  const result = describe(`<p>https&colon;&sol;&sol;example&period;invalid&sol;private
    user&#64;example&#46;invalid 203&#46;0&#46;113&#46;7 2001&#58;db8&#58;&#58;7
    <span>https://exa</span><b>mple.invalid/private</b>
    <span>support</span><i>@example.invalid</i>
    https://exa\u200bmple.invalid/private
    Token&colon; short-private</p><noscript>Bitte aktivieren Sie JavaScript.</noscript>`);
  safe(result, ['user@', 'support', 'short-private', 'exa', 'mple']);
  assert.match(result.text, /Bitte aktivieren Sie JavaScript\./);
});

test('quoted delimiters, an unclosed script/comment/tag and misleading nested tags do not reveal hidden content', () => {
  const cases = [
    `<p>Visible.</p><script data-value=">">${SECRET}<p>script private words</p>`,
    `<p>Visible.</p><!-- ${SECRET}<p>comment private words</p>`,
    `<p>Visible.</p><div data-value="${SECRET}`,
    `<div hidden data-value=">"><p>nested private words</p></div><p>Visible.</p>`,
  ];
  for (const body of cases) {
    const result = describe(body); assert.equal(result.text, 'Visible.');
    safe(result, ['private words']);
  }
});

test('bounds input and the combined title/text, preserves supplied bytes and reports invalid UTF8', () => {
  const bytes = Buffer.concat([Buffer.from('<p>Visible.</p>'), Buffer.alloc(LIMITS.inputBytes, 32), Buffer.from(SECRET)]);
  const original = Buffer.from(bytes);
  const prefix = describe(bytes);
  assert.equal(prefix.inputTruncated, true); assert.equal(prefix.text, 'Visible.'); assert.deepEqual(bytes, original); safe(prefix);
  const long = describe(`<title>${'Long title '.repeat(40)}</title><p>${'Readable sentence. '.repeat(200)}</p>`);
  assert.ok(long.title.length <= LIMITS.titleCharacters); assert.equal(long.textTruncated, true); safe(long);
  const damaged = describe(Buffer.concat([Buffer.from('<p>Temporarily unavailable.</p>'), Buffer.from([255])]));
  assert.equal(damaged.utf8Valid, false); assert.match(damaged.text, /^Temporarily unavailable\./); safe(damaged);
  assert.deepEqual(describe(''), {title:null,text:'',inputTruncated:false,textTruncated:false,utf8Valid:true});
});

test('network primitives are unused and invalid input has a constant safe error', () => {
  const previous = globalThis.fetch; let calls = 0;
  globalThis.fetch = () => { calls++; throw Error(SECRET); };
  try {
    safe(describe(`<script>fetch('https://example.invalid/${SECRET}')</script><p>Try again later.</p>`));
    assert.equal(calls, 0);
    assert.throws(() => describeEuropeRefusalDocument(SECRET), /^Error: europe_refusal_document_bytes$/);
  } finally { globalThis.fetch = previous; }
});
