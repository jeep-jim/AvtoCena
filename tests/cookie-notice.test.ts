import assert from 'node:assert/strict';
import {test} from 'node:test';
import {COOKIE_NOTICE_KEY, COOKIE_NOTICE_TTL_MS, createCookieNoticeAcknowledgement} from '../apps/web/lib/cookie-notice';

const now = Date.UTC(2026, 10, 30);
function storage(initial: string | null = null) {
  const values = new Map<string, string>(initial === null ? [] : [[COOKIE_NOTICE_KEY, initial]]);
  return {values, getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); }};
}

test('first visits and malformed records do not count as acknowledgements', () => {
  for (const value of [null, '{', 'null', 'true', '{}', '{"acknowledgedAt":"1"}', '{"acknowledgedAt":-1}']) {
    assert.equal(createCookieNoticeAcknowledgement().isAcknowledged(() => storage(value), now), false);
  }
});

test('a dismissal persists for reload and expires exactly after 180 days', () => {
  const saved = storage();
  createCookieNoticeAcknowledgement().acknowledge(() => saved, now);
  const reloaded = createCookieNoticeAcknowledgement();
  assert.equal(reloaded.isAcknowledged(() => saved, now), true);
  assert.equal(reloaded.isAcknowledged(() => saved, now + COOKIE_NOTICE_TTL_MS - 1), true);
  assert.equal(reloaded.isAcknowledged(() => saved, now + COOKIE_NOTICE_TTL_MS), false);
  assert.equal(reloaded.isAcknowledged(() => saved, now - 1), false, 'future records are invalid');
  assert.equal(saved.values.size, 1);
});

test('blocked storage still allows a dismissal in memory for this page', () => {
  const blocked = () => { throw new Error('Storage unavailable'); };
  const state = createCookieNoticeAcknowledgement();
  assert.equal(state.isAcknowledged(blocked, now), false);
  state.acknowledge(blocked, now);
  assert.equal(state.isAcknowledged(blocked, now + 1), true);
  assert.equal(state.isAcknowledged(blocked, now + COOKIE_NOTICE_TTL_MS), false);
  assert.equal(createCookieNoticeAcknowledgement().isAcknowledged(blocked, now), false, 'a new page cannot restore unavailable storage');
});

test('a rejected write keeps memory acknowledgement even when reads still work', () => {
  const readOnly = {getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); }};
  const state = createCookieNoticeAcknowledgement();
  state.acknowledge(() => readOnly, now);
  assert.equal(state.isAcknowledged(() => readOnly, now + 1), true);
  assert.equal(createCookieNoticeAcknowledgement().isAcknowledged(() => readOnly, now + 1), false);
});

test('an external storage change can clear or replace the remembered dismissal', () => {
  const saved = storage(), state = createCookieNoticeAcknowledgement();
  state.acknowledge(() => saved, now);
  saved.values.clear();
  state.forgetMemory();
  assert.equal(state.isAcknowledged(() => saved, now + 1), false);
  saved.values.set(COOKIE_NOTICE_KEY, JSON.stringify({acknowledgedAt: now + 2}));
  state.forgetMemory();
  assert.equal(state.isAcknowledged(() => saved, now + 3), true);
});

test('an acknowledgement already read from storage survives a later access failure', () => {
  const state = createCookieNoticeAcknowledgement();
  assert.equal(state.isAcknowledged(() => storage(JSON.stringify({acknowledgedAt: now})), now), true);
  assert.equal(state.isAcknowledged(() => { throw new Error('Access denied'); }, now + 1), true);
});
