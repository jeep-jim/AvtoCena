import {assertKoreaCollectionEnabled} from './korea-source-adapter.mjs';
import {safeKoreaStorageDiagnostic} from './korea-immutable-write.mjs';

const safe=error=>/^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message??'')?error.message:'korea_collection_guard_failed';
export function koreaStorageDiagnostic(error){
  return safeKoreaStorageDiagnostic(error?.storageDiagnostic) ?? undefined;
}

/** Owner controls use the same five-second successful-read cache as China.
 * Local capture checks this guard without network writes. Every actual paid
 * request and every durable storage phase separately checks a fresh lease.
 * A failed/disabled observation is sticky for this guard; no stale success can
 * authorize later work after that failure. */
export function createKoreaCollectionGuard({assertAuthority,readControls,policy,clock=Date.now,onFailure=()=>{}}){
  if(typeof assertAuthority!=='function'||typeof readControls!=='function')throw Error('korea_collection_guard_arguments');
  let until=0,pending,failure;
  const fail=(error,stage,controls)=>{
    if(failure)throw failure;
    failure??=error instanceof Error?error:Error('korea_collection_guard_failed');
    const detail={phase:'source_controls',stage,errorCode:safe(error)};
    const diagnostic=koreaStorageDiagnostic(error);if(diagnostic)detail.storageDiagnostic=diagnostic;
    if(stage==='owner_switch')detail.switches={marketEnabled:controls?.markets?.korea?.enabled===true,
      sourceEnabled:controls?.sources?.encar_feed?.enabled===true,policyPaused:policy.pausedMarkets?.korea===true};
    failure.koreaPreparation??=detail;onFailure(detail);throw failure;
  };
  const checkOwner=async(force=false)=>{
    if(failure)throw failure;
    if(!force&&clock()<until)return true;
    if(pending)return pending;
    pending=(async()=>{
      let controls,stage='controls_read';
      try{controls=await readControls();if(failure)throw failure;stage='owner_switch';assertKoreaCollectionEnabled(controls,policy);
        until=clock()+5000;return true;}catch(error){return fail(error,stage,controls);}
    })();
    try{return await pending;}finally{pending=undefined;}
  };
  const assertEnabled=async(force=false)=>{
    if(failure)throw failure;
    try{await assertAuthority();}catch(error){return fail(error,'lease');}
    return checkOwner(force);
  };
  return Object.freeze({checkOwner,assertEnabled});
}
