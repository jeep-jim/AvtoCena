export const COOKIE_NOTICE_KEY = 'avtocena_cookie_notice_v1';
export const COOKIE_NOTICE_TTL_MS = 180 * 24 * 60 * 60 * 1000;

type NoticeStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};
type StorageAccess = () => NoticeStorage;

function currentAcknowledgement(value: unknown, now: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= now
    && now - value < COOKIE_NOTICE_TTL_MS;
}

/** A remembered dismissal only; it never grants permission for another feature. */
export function createCookieNoticeAcknowledgement() {
  let memoryAt: number | null = null;
  let memoryOnly = false;

  return {
    isAcknowledged(storage: StorageAccess, now = Date.now()) {
      let raw: string | null;
      try { raw = storage().getItem(COOKIE_NOTICE_KEY); }
      catch { return currentAcknowledgement(memoryAt, now); }
      let at: unknown;
      try { at = raw ? JSON.parse(raw)?.acknowledgedAt : null; } catch { at = null; }
      if (currentAcknowledgement(at, now)) {
        memoryAt = at;
        memoryOnly = false;
        return true;
      }
      return memoryOnly && currentAcknowledgement(memoryAt, now);
    },
    acknowledge(storage: StorageAccess, now = Date.now()) {
      if (!currentAcknowledgement(now, now)) return;
      memoryAt = now;
      memoryOnly = true;
      try {
        storage().setItem(COOKIE_NOTICE_KEY, JSON.stringify({acknowledgedAt: now}));
        memoryOnly = false;
      } catch { /* Keep this page's dismissal when browser storage is unavailable. */ }
    },
    forgetMemory() {
      memoryAt = null;
      memoryOnly = false;
    },
  };
}
