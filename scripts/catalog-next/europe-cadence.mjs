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
