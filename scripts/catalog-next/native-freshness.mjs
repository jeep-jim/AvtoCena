import {koreaRefreshDecision} from './korea-cadence.mjs';
import {uaeRefreshDecision} from './uae-cadence.mjs';
import {europeGalleryDecision,europeRefreshDecision} from './europe-cadence.mjs';
import {parserMarketRefreshDecision,PARSER_REFRESH_HOURS} from './parser-market-cadence.mjs';
import {NATIVE_MARKETS} from './native-freshness-readonly.mjs';

const hour=3600000,day=24*hour;
const LEGACY_JAPAN_DETAIL={slotMs:hour,runMs:12*60000,source:'ajes_japan_feed'};
const ALEADO_PRIMARY_UTC=22*hour;
// The last reserve starts at 04:43 UTC, 6 h 43 min after the primary.
const ALEADO_TRADES_WINDOW=6*hour+43*60000+4*hour;
export const NATIVE_HEALTH_WORKFLOWS=Object.freeze({
  china:{file:'catalog-next-china-daily.yml',name:'China independent daily - accepted source and retained image',slotMs:3*hour,runMs:6*hour,source:'che168_feed'},
  korea:{file:'catalog-next-korea-cycle.yml',name:'Refresh independent Korea catalog',slotMs:hour,runMs:6*hour,source:'encar_feed'},
  uae:{file:'catalog-next-uae-cycle.yml',name:'Refresh independent UAE catalog',slotMs:hour,runMs:6*hour,source:'dubicars_feed'},
  europe:{file:'catalog-next-europe-cycle.yml',name:'Refresh independent EUROPE catalog',slotMs:hour,runMs:6*hour,source:'mobilede_feed'},
  green:{file:'catalog-next-green-cycle.yml',name:'Refresh independent Green catalog',slotMs:hour,runMs:6*hour,source:'akebono_green'},
  georgia:{file:'catalog-next-georgia-cycle.yml',name:'Refresh independent Georgia catalog',slotMs:hour,runMs:6*hour,source:'autopapa_georgia_open'},
  japan:{file:'aleado-japan-cycle.yml',name:'Japan Aleado independent import',slotMs:18*hour,runMs:4*hour,source:'aleado_japan_feed'},
});
const need=(value,code)=>{if(!value)throw Error('native_freshness_'+code);};
const time=value=>{const at=Date.parse(value);need(typeof value==='string'&&Number.isFinite(at),'clock');return at;};
const unknown=(market,reason)=>({market,status:'unknown',reason,failure:false,observationComplete:false});
const active=run=>run&&['queued','in_progress','waiting','pending','requested'].includes(run.status);

function ownerEnabled(market,controls,policy,georgiaMode,source=NATIVE_HEALTH_WORKFLOWS[market].source){
  need(controls?.version===1&&policy&&typeof policy==='object','controls_unavailable');
  const sources=[source];
  if(market==='georgia'&&georgiaMode!=='provider-preserving')sources.push('myauto_georgia_list');
  // The paid-feed collectors read pausedMarkets. Native parser cycles and AJ
  // request handling use collection controls and do not consume that old policy.
  if(['china','korea','uae','europe'].includes(market)&&policy.pausedMarkets?.[market]===true
    ||controls.markets?.[market]?.enabled===false)return false;
  need(controls.markets?.[market]?.enabled===true,'controls_unknown');
  for(const id of sources){
    if(controls.sources?.[id]?.enabled===false)return false;
    need(controls.sources?.[id]?.enabled===true,'controls_unknown');
  }
  return true;
}
function workflowState(workflow,profile,now){
  if(!workflow)return {known:false,busy:false,disabled:false,scheduleMissing:false,lastRunFailed:false};
  const run=workflow.latestRun,last=workflow.lastScheduledAt;
  const busy=(workflow.activeRuns??[]).some(row=>active(row)&&now>=time(row.startedAt)&&now-time(row.startedAt)<profile.runMs);
  return {known:true,busy,disabled:workflow.state!=='active',manualPause:workflow.state==='disabled_manually',
    scheduleMissing:last===null||now-time(last)>2*profile.slotMs,
    lastRunFailed:run&&['failure','timed_out','action_required','startup_failure'].includes(run.conclusion),
    lastRunAt:run?time(run.startedAt):null};
}
function sourceDecision(market,accepted,now){
  const args={accepted,intent:null,now:new Date(now).toISOString()};
  return market==='korea'?koreaRefreshDecision(args):market==='uae'?uaeRefreshDecision(args)
    :market==='europe'?europeRefreshDecision(args):parserMarketRefreshDecision({...args,market});
}

/** Observation policy only. Native source deadlines, leases and workflows are
 * never changed. One existing trigger interval allows the normal cycle to start;
 * two missing trigger intervals expose a missing scheduler independently of age. */
export function assessNativeFreshness({market,snapshot,controls,policy={},georgiaMode,workflow=null,coverage,now=Date.now()}){
  try{
    need(NATIVE_MARKETS.includes(market)&&Number.isSafeInteger(now),'assessment');
    const enabled=ownerEnabled(market,controls,policy,georgiaMode),profile=NATIVE_HEALTH_WORKFLOWS[market];
    const lane=workflowState(workflow,profile,now);
    const base={market,status:'unknown',reason:null,failure:false,observationComplete:Boolean(workflow)&&(market!=='georgia'||Boolean(coverage)),workflow,
      scheduleMissing:lane.known?lane.scheduleMissing:null,accepted:null,source:null,publication:null,...(market==='georgia'?{sourceCoverage:coverage??null}:{} )};
    if(!enabled||lane.manualPause)return {...base,status:'paused',reason:!enabled?'owner_control_disabled':'workflow_disabled_manually',observationComplete:true};
    if(!snapshot)return {...base,...unknown(market,'state_unavailable')};
    if(market==='georgia'&&coverage){
      base.sourceCoverage={...coverage,providers:coverage.providers.map(provider=>{
        const enabled=controls.sources?.[provider.sourceId]?.enabled,observed=provider.sourceObservedAt;
        const ageMs=observed===null?null:now-time(observed);need(ageMs===null||ageMs>=0,'future_provider');
        // No age exists for a verified empty carry-over. Never exempt a
        // retained listing or a provider expected to refresh on this cycle.
        const emptyCarry=georgiaMode==='provider-preserving'&&coverage.mode==='provider_preserving'
          &&provider.sourceId==='myauto_georgia_list'&&provider.status==='retained_previous'
          &&provider.sourceCount===0&&observed===null;
        const freshness=enabled===false?'paused':enabled===true&&emptyCarry?'empty_retained':enabled!==true||ageMs===null?'unknown'
          :ageMs>=PARSER_REFRESH_HOURS.georgia*hour+profile.slotMs?'overdue':'within_interval';
        return {...provider,ageMs,freshness};
      })};
      if(base.sourceCoverage.providers.some(provider=>provider.freshness==='unknown'))base.observationComplete=false;
    }
    if(lane.disabled)return {...base,status:'blocked',reason:'workflow_unavailable',failure:true};
    let held=false;
    if(market==='china'){
      const {generationId,sourceObservedAt,runtimeSha,manifestSha256,rows,dueAtMs}=snapshot;
      const observed=time(sourceObservedAt);
      need(/^gen_china_[0-9]+_[0-9]+$/.test(generationId)&&/^[0-9a-f]{40}$/.test(runtimeSha)
        &&/^[0-9a-f]{64}$/.test(manifestSha256)&&Number.isSafeInteger(rows)&&rows>0&&observed<=now
        &&Number.isSafeInteger(dueAtMs)&&dueAtMs>observed&&dueAtMs<=observed+day,'live_china');
      base.accepted={generationId,sourceObservedAt,runtimeSha,manifestSha256,rows,acceptedAt:null};
      base.source={due:now>=dueAtMs,dueAt:new Date(dueAtMs).toISOString(),ageMs:now-observed,overdueMs:Math.max(0,now-dueAtMs)};
      base.publication={inspection:'active_mount',webHealthy:snapshot.webHealthy===true};
      if(!base.publication.webHealthy)return {...base,status:'blocked',reason:'web_health_unconfirmed',failure:true};
    }else{
      const {accepted,intent,lease}=snapshot,current=accepted.value?.current,holder=lease.value;
      held=holder?.status==='held'&&time(holder.expiresAt)>now;
      const pending=['pending','prepared'].includes(intent.value?.status)||Boolean(accepted.value?.pending);
      let inspection='resolved';
      if(intent.value?.status==='committed'&&intent.value.acceptedSha256!==accepted.sha256)inspection='conflict';
      base.publication={intentStatus:intent.value?.status??null,inspection,leaseStatus:holder?.status??null,
        leaseExpiresAt:holder?.expiresAt??null,leaseExpired:holder?.status==='held'?!held:null};
      if(current){
        const observed=time(current.sourceObservedAt),acceptedAt=accepted.value.acceptedAt??accepted.value.commit?.acceptedAt;
        need(observed<=now&&time(acceptedAt)<=now,'future_state');
        base.accepted={generationId:current.generationId,manifestSha256:current.manifestSha256??current.generationManifestSha256,
          sourceObservedAt:current.sourceObservedAt,acceptedAt,runtimeSha:current.runtimeSha};
        const decision=sourceDecision(market,accepted.value,now);
        base.source={...decision,ageMs:now-observed,overdueMs:Math.max(0,now-time(decision.dueAt))};
        if(market==='europe'){
          // The Europe timer can refresh photos after 24 hours even while
          // the accepted source is still inside its separate 48-hour window.
          const gallery=europeGalleryDecision({accepted:accepted.value,now:new Date(now).toISOString()});
          base.gallery={...gallery,overdueMs:Math.max(0,now-time(gallery.dueAt))};
        }
      }
      if(inspection==='conflict')return {...base,status:'blocked',reason:'publication_state_conflict',failure:true};
      if(base.sourceCoverage?.providers.some(provider=>provider.freshness==='overdue'))
        return {...base,status:'overdue',reason:'individual_source_coverage_past_due',failure:true};
      if(pending){
        const since=intent.value?.createdAt??intent.value?.preparedAt??accepted.value.pending.createdAt;
        need(time(since)<=now,'future_intent');base.publication.pendingSince=since;
        const exhausted=now-time(since)>=profile.runMs+profile.slotMs;
        return {...base,status:!exhausted&&(held||lane.busy)?'busy':'reconciliation_pending',
          reason:exhausted?'publication_exceeds_native_window':'unfinished_publication',failure:exhausted||!held&&!lane.busy};
      }
    }
    if(!base.accepted)return {...base,status:held||lane.busy?'busy':'uninitialized',reason:'accepted_generation_missing',failure:!held&&!lane.busy};
    // A held market lease can belong to retention or code publication. It is
    // never described as evidence that a fresh supplier collection is underway.
    if(base.source.due&&base.source.overdueMs>=profile.runMs+profile.slotMs)
      return {...base,status:'overdue',reason:'accepted_source_exceeds_native_window',failure:true};
    if(held||lane.busy)return {...base,status:'busy',reason:'market_operation_active'};
    if(base.source.due&&(base.source.overdueMs>=profile.slotMs||lane.lastRunFailed&&lane.lastRunAt>=time(base.source.dueAt)))
      return {...base,status:'overdue',reason:'accepted_source_past_due',failure:true};
    const galleryDue=base.source.due===false&&base.gallery?.due===true;
    if(galleryDue&&(base.gallery.overdueMs>=profile.slotMs||lane.lastRunFailed&&lane.lastRunAt>=time(base.gallery.dueAt)))
      return {...base,status:'overdue',reason:'europe_gallery_past_due',failure:true};
    if(lane.scheduleMissing){
      // Keep missed cron visible. Escalate immediately near the deadline, on
      // failed runs, absent history or a gap of a full native run window.
      const early=workflow.lastScheduledAt!=null && workflow.latestRun?.conclusion==='success'
        && !base.source.due && time(base.source.dueAt)-now>profile.slotMs
        && now-time(workflow.lastScheduledAt)<profile.runMs && base.observationComplete;
      return {...base,status:'schedule_missing',reason:'two_trigger_intervals_missing',failure:!early};
    }
    if(market==='georgia'&&!coverage)return {...base,status:'unknown',reason:'source_coverage_unavailable',observationComplete:false};
    if(galleryDue)return {...base,status:'due',reason:'awaiting_europe_gallery_cycle'};
    return {...base,status:base.source.due?'due':'not_due',reason:base.source.due?'awaiting_normal_cycle':'accepted_source_within_interval'};
   }catch(error){
    const reason=error?.message;
    return unknown(market,['native_freshness_controls_unknown','native_freshness_controls_unavailable','native_freshness_future_state','native_freshness_clock','europe_cadence_input','europe_cadence_observation'].includes(reason)?reason:'invalid_or_unavailable_observation');
  }
}

export function assessJapanDetailFreshness({checkpoint,controls,policy={},workflow=null,now=Date.now()}){
  try{
    const enabled=ownerEnabled('japan',controls,policy,undefined,LEGACY_JAPAN_DETAIL.source);
    const lane=workflowState(workflow,LEGACY_JAPAN_DETAIL,now);
    const base={market:'japan',scope:'existing_detail_cache_only',status:'unknown',reason:null,failure:false,
      observationComplete:Boolean(workflow),workflow,scheduleMissing:lane.known?lane.scheduleMissing:null,currentDetailFreshness:'not_observed',listCountFreshness:'not_observed',fullCatalogCoverageClaimed:false};
    if(!enabled||lane.manualPause)return {...base,status:'paused',reason:!enabled?'owner_control_disabled':'workflow_disabled_manually',observationComplete:true};
    if(checkpoint===undefined)return {...base,...unknown('japan','checkpoint_unavailable')};
    if(checkpoint===null)return {...base,status:'uninitialized',reason:'checkpoint_missing_schedule_cannot_initialize',failure:true};
    need(time(checkpoint.initializedAt)<=now&&time(checkpoint.cycleStartedAt)<=now
      &&(!checkpoint.cycleCompletedAt||time(checkpoint.cycleCompletedAt)<=now),'future_checkpoint');
    const held=checkpoint.holder&&time(checkpoint.holder.until)>now,counts=checkpoint.cycleCounts;
    const missed=checkpoint.oldestMissedObservedAt;
    const incomplete=checkpoint.cycleCompletedAt===null;
    // The worker counts expired archives and removes unconfirmed attempts from
    // pending. Both persist until the next new sweep; neither is a current
    // detail readback, nor does oldestMissedObservedAt date the pending keys.
    // Keep the sweep deadline observable even when a missing trigger or a live lease
    // takes priority in the overall status. Neither flag authorizes a dispatch.
    const overdue=now-time(incomplete?checkpoint.cycleStartedAt:checkpoint.cycleCompletedAt)>day+hour;
    base.sweep={overdue,startedAt:checkpoint.cycleStartedAt,completedAt:checkpoint.cycleCompletedAt,
      pendingInCurrentPage:checkpoint.pending.length,moreInventoryPages:!checkpoint.listingDone,
      history:{counts,oldestMissedObservedAt:missed,oldestMissedAgeMs:missed===null?null:now-time(missed)},
      unreadBacklogAge:checkpoint.pending.length||!checkpoint.listingDone?'unknown':null,
      leaseHeld:Boolean(held),dailySiteAttempts:checkpoint.daily.siteAttempts,
      coverageComplete:!incomplete&&['unconfirmed','expired','invalid','missing'].every(key=>counts[key]===0)};
    if(lane.disabled)return {...base,status:'blocked',reason:'workflow_unavailable',failure:true};
    if(held||lane.busy)return {...base,status:'busy',reason:'detail_operation_active'};
    if(lane.scheduleMissing)return {...base,status:'schedule_missing',reason:'two_trigger_intervals_missing',failure:true};
    if(incomplete&&overdue)
      return {...base,status:'overdue',reason:'daily_sweep_unfinished',failure:true};
    if(!incomplete&&overdue)
      return {...base,status:'overdue',reason:'daily_sweep_missing',failure:true};
    // A sweep can save completion before its own cleanup fails. Its timestamp
    // cannot establish a successful workflow run; use the actual last result.
    if(lane.lastRunFailed)
      return {...base,status:'blocked',reason:'last_detail_sweep_failed',failure:true};
    return {...base,status:incomplete?'due':'not_due',reason:incomplete?'bounded_continuation_pending':'daily_sweep_completed'};
  }catch{return {...unknown('japan','invalid_or_unavailable_checkpoint'),scope:'existing_detail_cache_only',
    currentDetailFreshness:'not_observed',listCountFreshness:'not_observed',fullCatalogCoverageClaimed:false};}
}

function aleadoSoldSlot(now){
  // Sold imports open at 01:00 in Krasnoyarsk on the 1st and 15th.
  const local=new Date(now+7*hour);
  const year=local.getUTCFullYear(),month=local.getUTCMonth();
  const slot=dayOfMonth=>Date.UTC(year,month,dayOfMonth,1)-7*hour;
  if(now>=slot(15))return slot(15);
  if(now>=slot(1))return slot(1);
  return Date.UTC(year,month-1,15,1)-7*hour;
}

function aleadoSection(value,slot,window,now,minimumRows=1){
  need(Number.isSafeInteger(value?.rows)&&value.rows>=minimumRows,'aleado_rows');
  const {publishedAt}=value;
  if(publishedAt===null)return {rows:value.rows,publishedAt:null,status:'unknown'};
  need(Number.isSafeInteger(publishedAt)&&publishedAt>0&&publishedAt<=Math.floor(now/1000),'aleado_timestamp');
  const at=publishedAt*1000;
  return {rows:value.rows,publishedAt:new Date(at).toISOString(),
    status:at>=slot?'accepted':now>=slot+window?'overdue':'awaiting_slot'};
}

export function assessAleadoFreshness({observation,controls,policy={},workflow=null,now=Date.now()}){
  const base={...unknown('japan','aleado_observation_unavailable'),scope:'aleado',workflow,sections:null,scheduleMissing:null};
  try{
    const enabled=ownerEnabled('japan',controls,policy),lane=workflowState(workflow,NATIVE_HEALTH_WORKFLOWS.japan,now);
    base.scheduleMissing=lane.known?lane.scheduleMissing:null;
    if(!enabled||lane.manualPause)return {...base,status:'paused',reason:!enabled?'owner_control_disabled':'workflow_disabled_manually',observationComplete:true};
    if(lane.disabled)return {...base,status:'blocked',reason:'workflow_unavailable',failure:true};
    if(observation?.kind==='aleado-live-observation-v1'&&observation.status==='busy')
      return {...base,status:'busy',reason:'aleado_import_lock_held',observationComplete:Boolean(workflow)};
    if(observation?.kind!=='aleado-live-observation-v1'||observation.status!=='observed'
      ||observation.provider!=='aleado'||!/^[0-9a-f]{40}$/.test(observation.releaseSha??''))return base;
    const tradesSlot=Math.floor((now-ALEADO_PRIMARY_UTC)/day)*day+ALEADO_PRIMARY_UTC;
    const sections={
      trades:aleadoSection(observation.sections?.trades,tradesSlot,ALEADO_TRADES_WINDOW,now,0),
      sold:aleadoSection(observation.sections?.sold,aleadoSoldSlot(now),4*hour,now),
    };
    const values=Object.values(sections);
    const current={...base,sections,publication:{webHealthy:true,releaseSha:observation.releaseSha},
      observationComplete:Boolean(workflow)&&values.every(section=>section.status!=='unknown')};
    if(!workflow)return {...current,reason:'aleado_workflow_unavailable'};
    if(lane.busy)return {...current,status:'busy',reason:'aleado_operation_active'};
    if(lane.scheduleMissing)return {...current,status:'schedule_missing',reason:'aleado_schedule_missing',failure:true};
    if(values.some(section=>section.status==='overdue'))return {...current,status:'overdue',reason:'aleado_section_overdue',failure:true};
    if(values.some(section=>section.status==='unknown'))return {...current,reason:'aleado_section_receipt_unavailable'};
    if(lane.lastRunFailed)return {...current,status:'blocked',reason:'last_aleado_run_failed',failure:true};
    if(values.some(section=>section.status==='awaiting_slot'))return {...current,status:'due',reason:'aleado_scheduled_slot_open'};
    if(sections.trades.rows===0)return {...current,status:'empty',reason:'aleado_trades_empty'};
    return {...current,status:'not_due',reason:'aleado_sections_accepted'};
  }catch{return base;}
}

export function nativeFreshnessReport(markets,{checkedAt,controllerSha,runId,transport}){
  const failures=markets.filter(row=>row.failure).map(row=>row.market);
  const unknowns=markets.filter(row=>!row.observationComplete).map(row=>row.market);
  return {version:1,kind:'native-market-freshness-v1',checkedAt,controllerSha,runId,
    ok:failures.length===0&&unknowns.length===0,failures,unknowns,markets,transport,
    mutations:{storageWrites:0,providerRequests:0,hostRequests:0,workflowDispatches:0},
    exitCode:failures.length?1:unknowns.length?2:0};
}

export function nativeFreshnessSummary(report){
  const date=value=>value?new Intl.DateTimeFormat('ru-RU',{timeZone:'Asia/Krasnoyarsk',dateStyle:'short',timeStyle:'medium'}).format(new Date(value)):'—';
  const rows=report.markets.map(row=>`| ${row.market} | ${row.source?.due===false?'within_interval':row.source?.due?'due':'—'} | ${date(row.workflow?.lastScheduledAt)} | ${row.status} | ${date(row.accepted?.sourceObservedAt??row.sweep?.completedAt)} | ${date(row.source?.dueAt)} | ${row.market==='georgia'?(row.sourceCoverage?.marketCoverageComplete?'complete':row.sourceCoverage?'partial':'unknown'):row.market==='japan'?(row.scope==='aleado'?'Aleado public sections':'existing details only'):row.market==='china'?'active mount':'accepted generation'} | ${row.reason} |`);
  const europeGallery=report.markets.find(row=>row.market==='europe')?.gallery;
  const georgia=report.markets.find(row=>row.market==='georgia')?.sourceCoverage;
  const japanRow=report.markets.find(row=>row.market==='japan');
  const japan=japanRow?.sweep;
  const aleado=japanRow?.sections?['','### Japan Aleado public sections','',
    '| Section | Public rows | Published (Asia/Krasnoyarsk) | Window |','|---|---|---|---|',
    ...Object.entries(japanRow.sections).map(([name,value])=>`| ${name} | ${value.rows} | ${date(value.publishedAt)} | ${value.status} |`)]:[];
  const detailHistory=japan?['',
    `Japan detail sweep overdue: ${japan.overdue==null?'unknown':japan.overdue?'yes':'no'}.`,
    `Japan sweep history: ${japan.history.counts.expired} expired archive records; ${japan.history.counts.unconfirmed} unconfirmed attempts. These are cumulative observations, not current detail readbacks.`,
    `Pending in the current page: ${japan.pendingInCurrentPage}; later inventory pages: ${japan.moreInventoryPages?'yes':'no'}; unread backlog age: ${japan.unreadBacklogAge??'not applicable'}. Current detail freshness is not observed.`]:[];
  const providers=georgia?['','### Georgia source coverage','',
    '| Source | Coverage | Observed (Asia/Krasnoyarsk) | Freshness |','|---|---|---|---|',
    ...georgia.providers.map(row=>`| ${row.sourceId} | ${row.status} | ${row.sourceObservedAt?date(row.sourceObservedAt):'unknown'} | ${row.freshness} |`)]:[];
  return ['## Native market freshness',`Checked: ${date(report.checkedAt)} (Asia/Krasnoyarsk). Source dates are not acceptance/repricing dates.`,
    `Missing scheduled triggers: ${report.markets.filter(row=>row.scheduleMissing===true).map(row=>row.market).join(', ')||'none confirmed'}.`,
    '', '| Market | Source window | Last scheduled trigger | Monitor | Source / completed sweep | Next due | Coverage | Reason |',
    '|---|---|---|---|---|---|---|---|',...rows,'',
    `Confirmed problems: ${report.failures.join(', ')||'none'}. Unknown observations: ${report.unknowns.join(', ')||'none'}.`,
    ...(europeGallery?['',`Europe photo snapshot window: ${europeGallery.due?'due':'within interval'}. Next due: ${date(europeGallery.dueAt)} (Asia/Krasnoyarsk).`]:[]),
    ...providers,...detailHistory,...aleado,'','Georgia retained providers keep their original dates.',
    ...(japan?['Japan LIST/COUNT freshness is not observed by this detail-cache check.']:[]),
    'This observer cannot collect, publish, acquire a lease, dispatch a workflow, or change owner controls.',''].join('\n');
}
