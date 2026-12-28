import {setTimeout as pause} from 'node:timers/promises';

export async function retryHealthRead(read, sha, wait = pause) {
  for (let attempt = 0; ; attempt++) {
    try { return await read(sha); }
    catch (error) {
      if (attempt >= 2 || !['china_daily_release_health_timeout','china_daily_release_health_transport'].includes(error?.message)) throw error;
      await wait(1000 * (attempt + 1));
    }
  }
}

/** Read the public reader identity before the independent health verification.
 * Keep transport failures in the same bounded retry policy as the second read. */
export async function readChinaDailyPreparationRevision({
  fetcher = fetch,
  signal = AbortSignal.timeout(15_000),
} = {}) {
  let response;
  try {
    response = await fetcher('https://avtocena.com/api/health', {
      cache: 'no-store', redirect: 'manual', signal,
    });
  } catch {
    throw Error('china_daily_release_health_' + (signal.aborted ? 'timeout' : 'transport'));
  }
  // A redirect never supplies a reader identity and is not retryable.
  if (!response.ok) throw Error('china_daily_entry_reader_status');
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw Error(signal.aborted ? 'china_daily_release_health_timeout' : 'china_daily_entry_reader_json');
  }
  const live = payload?.releaseSha;
  if (typeof live !== 'string' || !/^[a-f0-9]{40}$/.test(live))
    throw Error('china_daily_entry_reader_revision');
  return live;
}
