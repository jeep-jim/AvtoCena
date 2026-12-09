export const EUROPE_GC_WORKERS = 4;

/** Fixed concurrency, no retries. A failed worker stops new admission; callers
 * regain control only after every already-started worker has settled. Workers
 * must call assertActive() immediately before their destructive operation.
 * fail(error) latches a known failure while that worker drains nested reads. */
export async function runEuropeGcWorkPool(items,worker) {
  if (!Array.isArray(items) || typeof worker !== 'function') throw Error('europe_gc_pool_arguments');
  const queue = [...items]; let next = 0,failed = false,failure;
  const fail = error => { if (!failed) { failed = true; failure = error; } };
  const context = Object.freeze({fail,assertActive() { if (failed) throw failure; }});
  await Promise.all(Array.from({length:Math.min(EUROPE_GC_WORKERS,queue.length)},async () => {
    while (!failed && next < queue.length) {
      const item = queue[next++];
      try { await worker(item,context); }
      catch (error) { fail(error); }
    }
  }));
  if (failed) throw failure;
}
