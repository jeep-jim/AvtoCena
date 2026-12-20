import {japanLifecycleFor} from './japan-first-results-select.mjs';
// C6 adds a private-candidate readiness gate. It does not replace any public
// browser acceptance or change the immutable application/source profiles.
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {japanNationalIdentity, JAPAN_NATIONAL_RUNTIME} from './japan-national-successor-scope.mjs';
import {JAPAN_COMBINED_QUERY_HASH, JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,
  japanCombinedCountPassed, nationalCountPassed, nationalSummaryMatches} from './japan-drive-code-browser.mjs';

export const JAPAN_CANDIDATE_WARMUP_POLICY = 'japan-private-candidate-count-v1';
// The native filtered projection may legally spend 30 minutes from its first
// accepted supplier group to the sealed final group.  The private release gate
// must not delete that still-authorized candidate ten minutes earlier.  Keep a
// small, fixed margin for the final COUNT/LIST/seal reads; this does not add a
// retry, another SSR, or any extra supplier request.
export const JAPAN_CANDIDATE_PROJECTION_WINDOW_MS = 30 * 60 * 1000;
export const JAPAN_CANDIDATE_WARMUP_BUDGET_MS = JAPAN_CANDIDATE_PROJECTION_WINDOW_MS + 3 * 60 * 1000;
export const JAPAN_CANDIDATE_WARMUP_POLL_MS = 5000;
export const JAPAN_CANDIDATE_WARMUP_MAX_POLLS = JAPAN_CANDIDATE_WARMUP_BUDGET_MS / JAPAN_CANDIDATE_WARMUP_POLL_MS;
const hash = value => createHash('sha256').update(value).digest('hex');
const need = (value, code) => { if (!value) throw Error('china_japan_candidate_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, names) => object(value) && Object.keys(value).sort().join(',') === [...names].sort().join(',');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const integer = (value, min = 0) => Number.isSafeInteger(value) && value >= min;
const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const stable = value => Array.isArray(value) ? value.map(stable) : object(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
export const japanCandidateWarmupProofSha256 = value => hash(JSON.stringify(stable(value)));
const queryHash = lane => lane === 'base' ? JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH : JAPAN_COMBINED_QUERY_HASH;
const bindingKeys = ['version','kind','policy','runtimeSha','controllerSha','imageId','nonceSha256','candidateSha256'];
const stepKeys = [...bindingKeys,'step','state','checkedAt','elapsedMs','result'];
const listKeys = ['queryHash','rows','idsSha256','total','countSummary','hasMore','nextCursorSha256',
  'pageCount','lastCursorSha256','classificationPassed','sourceScopeComplete','reads','complete'];
const steps = new Set(['start_combined','read_combined','list_combined','start_base','read_base','list_base','seal']);

function checkedPlan(plan) {
  need((japanLifecycleFor(plan?.runtimeSha).japanNationalIdentity(plan) && plan.runtimeSha === japanLifecycleFor(plan?.runtimeSha).JAPAN_NATIONAL_RUNTIME
    || japanNationalIdentity(plan) && plan.runtimeSha === JAPAN_NATIONAL_RUNTIME)
    && plan.mode === 'code-update' && plan.japanCandidateWarmupPolicy === JAPAN_CANDIDATE_WARMUP_POLICY
    && /^[a-f0-9]{40}$/.test(plan.controllerSha ?? '') && /^sha256:[a-f0-9]{64}$/.test(plan.imageId ?? '')
    && /^[a-f0-9]{32}$/.test(plan.nonce ?? ''), 'plan');
}
function checkedBinding(value, plan, kind) {
  checkedPlan(plan);
  need(value.version === 1 && value.kind === kind && value.policy === JAPAN_CANDIDATE_WARMUP_POLICY
    && value.runtimeSha === plan.runtimeSha && value.controllerSha === plan.controllerSha
    && value.imageId === plan.imageId && value.nonceSha256 === hash(plan.nonce)
    && digest(value.candidateSha256), 'binding');
}
function checkedTime(value, now) {
  need(date(value.checkedAt) && integer(value.elapsedMs) && value.elapsedMs <= JAPAN_CANDIDATE_WARMUP_BUDGET_MS
    && Number.isFinite(now) && Date.parse(value.checkedAt) <= now + 5000, 'time');
}
function checkedCount(count, lane, now) {
  need(lane === 'base' ? nationalCountPassed(count) : japanCombinedCountPassed(count), 'count');
  const observed = Date.parse(count.countSummary.observedAt);
  need(Date.parse(count.checkedAt) <= now + 5000 && now - observed < 1800000, 'count_freshness');
  return count;
}
function checkedSsr(value) {
  need(keys(value,['httpStatus','mimeCategory','bodySha256','bytes']) && value.httpStatus === 200
    && value.mimeCategory === 'html' && digest(value.bodySha256) && integer(value.bytes,1)
    && value.bytes <= 20 * 1024 * 1024, 'ssr');
}
function checkedList(value, lane, count) {
  need(keys(value,listKeys) && value.queryHash === queryHash(lane) && integer(value.rows,1) && value.rows <= 24
    && digest(value.idsSha256) && value.total === count.total && nationalSummaryMatches(value.countSummary,count)
    && value.rows <= value.total && typeof value.hasMore === 'boolean'
    && (value.hasMore ? digest(value.nextCursorSha256) : value.nextCursorSha256 === null)
    && value.classificationPassed === true && value.complete === true && typeof value.sourceScopeComplete === 'boolean'
    && integer(value.reads,1), 'list');
  if (lane === 'base') need(value.rows === 24 && value.hasMore === true && value.sourceScopeComplete === true
    && value.reads <= 8 && value.pageCount === Math.ceil(count.total / 24) && digest(value.lastCursorSha256), 'base_navigation');
  else need(value.pageCount === null && value.lastCursorSha256 === null, 'combined_navigation');
}

export function checkedJapanCandidateWarmupProof(value, plan, now = Date.now()) {
  need(keys(value,[...bindingKeys,'startedAt','checkedAt','elapsedMs','passed','base','combined',
    'ingressSwitched','postSwitchAcceptanceRequired']), 'proof_shape');
  checkedBinding(value,plan,'japan-candidate-warmup-v1'); checkedTime(value,now);
  need(value.passed === true && value.ingressSwitched === false && value.postSwitchAcceptanceRequired === true
    && date(value.startedAt) && Date.parse(value.startedAt) <= Date.parse(value.checkedAt)
    && Date.parse(value.checkedAt) - Date.parse(value.startedAt) <= JAPAN_CANDIDATE_WARMUP_BUDGET_MS + 1000, 'proof_state');
  for (const lane of ['combined','base']) {
    const row = value[lane];
    need(keys(row,['queryHash','ssr','count','list']) && row.queryHash === queryHash(lane), 'proof_query');
    checkedSsr(row.ssr); checkedCount(row.count,lane,now); checkedList(row.list,lane,row.count);
    need(Date.parse(row.count.checkedAt) >= Date.parse(value.startedAt)
      && Date.parse(row.count.checkedAt) <= Date.parse(value.checkedAt), 'proof_count_time');
  }
  need(value.combined.count.total <= value.base.count.total, 'proof_totals');
  return value;
}

export function checkedJapanCandidateWarmupReply(value,{plan,step,now = Date.now(),count} = {}) {
  need(steps.has(step) && keys(value,stepKeys) && value.step === step, 'reply_shape');
  checkedBinding(value,plan,'japan-candidate-step-v1'); checkedTime(value,now);
  const lane = step.endsWith('_base') ? 'base' : 'combined';
  if (step.startsWith('start_')) {
    need(value.state === 'started','reply_state'); checkedSsr(value.result);
  } else if (step.startsWith('read_')) {
    need(keys(value.result,['requestedQueryHash','count']) && value.result.requestedQueryHash === queryHash(lane),'reply_query');
    if (value.state === 'pending') need(value.result.count === null,'pending');
    else { need(value.state === 'ready','reply_state'); checkedCount(value.result.count,lane,now); }
  } else if (step.startsWith('list_')) {
    need(value.state === 'ready' && count,'reply_state'); checkedCount(count,lane,now); checkedList(value.result,lane,count);
  } else {
    need(value.state === 'sealed','reply_state'); checkedJapanCandidateWarmupProof(value.result,plan,now);
    need(value.candidateSha256 === value.result.candidateSha256,'seal_candidate');
  }
  return value;
}

export async function runJapanCandidateWarmup({session,plan,assertAuthority,onProgress = () => {},
  now = Date.now,pause = delay} = {}) {
  checkedPlan(plan);
  need(session && typeof session.call === 'function' && typeof assertAuthority === 'function'
    && typeof onProgress === 'function' && typeof now === 'function' && typeof pause === 'function','arguments');
  const started = now(), deadline = started + JAPAN_CANDIDATE_WARMUP_BUDGET_MS;
  let candidateSha256;
  let polls = 0;
  const observed = {};
  const read = async (step, count) => {
    if (step.startsWith('read_')) need(++polls <= JAPAN_CANDIDATE_WARMUP_MAX_POLLS,'poll_limit');
    need(now() < deadline,'deadline');
    await assertAuthority();
    need(now() < deadline,'deadline');
    const raw = await session.call('japan_candidate',{step});
    // A successful HTTP result never substitutes for fresh publication authority.
    await assertAuthority();
    need(now() <= deadline,'deadline');
    const result = checkedJapanCandidateWarmupReply(raw,{plan,step,count,now:now()});
    candidateSha256 ??= result.candidateSha256;
    need(result.candidateSha256 === candidateSha256,'candidate_changed');
    await onProgress({phase:'release_japan_candidate_' + step,state:result.state,elapsedMs:now()-started});
    return result;
  };
  // The exact combined query populates the common weighted bins. The later
  // ordinary AWD SSR/LIST must independently prove its current native tail.
  // LIST is never retried or interpreted as an asynchronous COUNT response.
  for (const lane of ['combined','base']) {
    const ssr = (await read('start_' + lane)).result;
    let count;
    for (;;) {
      const row = await read('read_' + lane);
      if (row.state === 'ready') { count = row.result.count; break; }
      const remaining = deadline - now(); need(remaining > 0,'deadline');
      await pause(Math.min(JAPAN_CANDIDATE_WARMUP_POLL_MS,remaining));
    }
    const list = (await read('list_' + lane,count)).result;
    observed[lane] = {queryHash:queryHash(lane),ssr,count,list};
  }
  const proof = (await read('seal')).result;
  need(JSON.stringify(stable(proof.base)) === JSON.stringify(stable(observed.base))
    && JSON.stringify(stable(proof.combined)) === JSON.stringify(stable(observed.combined)), 'seal_observations');
  return checkedJapanCandidateWarmupProof(proof,plan,now());
}
