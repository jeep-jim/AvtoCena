// Both entry points build privately. Only the existing conditional lease can
// authorize host work. Do not retry ambiguous writes, staging or activation.
export async function acquirePublicationLease({state, owner, nonce, leaseMs, now,
  waitMs = 0, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), onWait = () => {}}) {
  if (!Number.isSafeInteger(waitMs) || waitMs < 0 || waitMs > 3600000) throw Error('publication_wait_budget');
  const deadline = now() + waitMs;
  let announced = false, conflict;
  for (;;) {
    const previous = await state.read('lease');
    const clock = now();
    if (conflict) {
      // Require a different holder observed after the failed conditional claim.
      if (previous.value?.status !== 'held' || previous.value.nonce === nonce ||
          previous.value.owner?.runId === owner.runId || Date.parse(previous.value.expiresAt) <= clock) throw conflict;
      conflict = null;
    }
    if (announced && clock >= deadline) return null;
    if (previous.value?.status !== 'held' || Date.parse(previous.value.expiresAt) <= clock) {
      try {
        return await state.acquireLease({previous, owner, nonce, expiresAt: new Date(clock + leaseMs).toISOString()});
      } catch (error) {
        if (!waitMs || error.message !== 'china_state_conflict') throw error;
        conflict = error;
        continue;
      }
    }
    if (clock >= deadline) return null;
    if (!announced) await onWait();
    announced = true;
    await sleep(Math.min(15000, deadline - clock));
  }
}
