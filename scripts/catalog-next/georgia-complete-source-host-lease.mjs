import {parserMarketStateModel} from './parser-market-state.mjs';
import {GEORGIA_HOST_CYCLE_PROFILE,validateGeorgiaHostBinding,georgiaHostNeed as need,georgiaHostExact as exact}
 from './georgia-complete-source-host-contract.mjs';

export const GEORGIA_HOST_CYCLE_LEASE_PROTOCOL='private-current-lease-read-v1';
export const GEORGIA_HOST_LEASE_KEY='catalog/market-rebuild/v1/georgia/lease.json';
export const georgiaHostIso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const sameOwner=(a,b)=>exact(a,['runId','attempt','revision'])&&['runId','attempt','revision'].every(key=>a[key]===b[key]);

/** A stable pin to an actually acquired lease. Its nonce is a private start
 * capability, never part of the source package, progress or public report. */
export function validateGeorgiaHostCycleLease(binding,cycleLease){
 validateGeorgiaHostBinding(binding);
 if(binding.workflow!==GEORGIA_HOST_CYCLE_PROFILE.workflow){need(cycleLease===undefined,'cycle_lease_forbidden');return null;}
 need(exact(cycleLease,['owner','epoch','nonce'])&&sameOwner(cycleLease.owner,binding.identity)
  &&Number.isSafeInteger(cycleLease.epoch)&&cycleLease.epoch>0
  &&typeof cycleLease.nonce==='string'&&/^[a-f0-9]{32}$/.test(cycleLease.nonce),'cycle_lease_binding');
 return Object.freeze({owner:Object.freeze(structuredClone(cycleLease.owner)),epoch:cycleLease.epoch,nonce:cycleLease.nonce});
}

/** Reuse the actual canonical state decoder, with only one private GET key and
 * an unconditional denied write. ETag/expiry may change on the same owner's
 * heartbeat; owner/epoch/nonce must remain exact for every operation. */
export function createGeorgiaHostCycleLeaseGuard({binding,cycleLease,storage,now=()=>new Date().toISOString()}){
 const pin=validateGeorgiaHostCycleLease(binding,cycleLease);need(pin&&storage&&typeof storage.read==='function','cycle_lease_capability');
 const model=parserMarketStateModel('georgia');need(model.keys.lease===GEORGIA_HOST_LEASE_KEY,'cycle_lease_key');
 const state=model.createState({now,storage:{
  read:async key=>{need(key===GEORGIA_HOST_LEASE_KEY,'cycle_lease_scope');return storage.read(key);},
  write:async()=>{throw Error('georgia_host_source_cycle_lease_read_only');}}});
 let failure,lastRunnerTime=-Infinity,checks=0;
 return Object.freeze({get checks(){return checks;},async assertCurrent(checkedAt){
  if(failure)throw failure;
  try{
   need(georgiaHostIso(checkedAt),'native_clock');const runnerTime=Date.parse(checkedAt);need(runnerTime>=lastRunnerTime,'native_clock');lastRunnerTime=runnerTime;
   const current=await state.read('lease'),value=current.value;
   need(current.found&&exact(value,['version','kind','market','epoch','status','owner','nonce','expiresAt'])&&value.status==='held'
    &&sameOwner(value.owner,pin.owner)&&value.epoch===pin.epoch&&value.nonce===pin.nonce,'cycle_lease_lost');
   const expires=Date.parse(value.expiresAt);
   const unexpired=()=>{const hostNow=now();need(georgiaHostIso(hostNow),'host_clock');const at=Math.max(Date.parse(hostNow),runnerTime);
    need(expires>at,'cycle_lease_expired');};
   unexpired();let consumed=false;
   // Only the current operation can consume this observation, after its fresh
   // controls read. The lease must still be live at that final boundary.
   return ()=>{if(failure)throw failure;
    try{need(!consumed,'cycle_lease_consumed');consumed=true;unexpired();checks++;return true;}
    catch(error){failure=Error(/^georgia_host_source_[a-z0-9_]{1,100}$/.test(error?.message??'')?error.message:'georgia_host_source_cycle_lease_unverified');throw failure;}};
  }catch(error){failure=Error(/^parser_state_[a-z0-9_]{1,100}$/.test(error?.message??'')?error.message:
    /^georgia_host_source_[a-z0-9_]{1,100}$/.test(error?.message??'')?error.message:'georgia_host_source_cycle_lease_unverified');throw failure;}
 }});
}
