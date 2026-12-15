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
