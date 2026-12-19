import {marketPolicy} from './market-policy.mjs';

/** Elapsed time, not day-of-month modulo. Repricing saved bytes cannot make
 * their observation fresh. An unresolved publication is reconciled first. */
export function europeRefreshDecision({accepted=null,intent=null,now=new Date().toISOString()}={}) {
  const clock=Date.parse(now),policy=marketPolicy('europe');
  if(!Number.isFinite(clock)||policy.minimumYear!==null||policy.intervalDays!==2)throw Error('europe_cadence_input');
  if(intent?.status==='prepared')return {due:false,reason:'reconcile_intent',dueAt:null};
  if(!accepted)return {due:true,reason:'initial',dueAt:now};
  const observed=Date.parse(accepted.current?.sourceObservedAt);
  if(!Number.isFinite(observed)||observed>clock)throw Error('europe_cadence_observation');
  const dueAt=new Date(observed+policy.intervalDays*86400000).toISOString();
  return {due:clock>=Date.parse(dueAt),reason:clock>=Date.parse(dueAt)?'source_due':'not_due',dueAt};
}

// /changes omits photo edits. The daily gallery pass uses the same full
// /offers snapshot, lease and publication path as the regular market refresh.
export function europeGalleryDecision(input={}) {
  const now=input.now??new Date().toISOString();
  const regular=europeRefreshDecision({...input,now});
  if(regular.reason!=='not_due')return regular;
  const observed=Date.parse(input.accepted.current.sourceObservedAt);
  const daily=observed+86400000;
  // The provider lifted its power limit. Only snapshots predating the
  // confirmed change need an early backfill, including after a failed retry.
  const change=Date.parse('2026-12-19T09:59:00Z');
  const backfill=input.event==='push' && observed<change && change<daily;
  const deadline=backfill?change:daily;
  const due=Date.parse(now)>=deadline;
  return {due,reason:due?(backfill?'power_backfill':'gallery_due'):'not_due',
    dueAt:new Date(deadline).toISOString()};
}
