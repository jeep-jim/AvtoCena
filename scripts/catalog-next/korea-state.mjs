import {createHash} from 'node:crypto';
import {isKoreaAuditedSellerBootstrapLineage} from './korea-bootstrap-audits.mjs';

export const KOREA_STATE_ROOT='catalog/market-rebuild/v1/korea/';
export const KOREA_LEASE_MS=15*60000;
export const KOREA_STATE_KEYS=Object.freeze(Object.fromEntries(['accepted','intent','lease'].map(name=>[name,KOREA_STATE_ROOT+name+'.json'])));
const SHA=/^[a-f0-9]{64}$/,REV=/^[a-f0-9]{40}$/,ID=/^[1-9]\d*$/,NONCE=/^[a-f0-9]{32}$/;
const need=(value,code)=>{if(!value)throw Error('korea_state_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const order=value=>Array.isArray(value)?value.map(order):object(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,order(value[key])])):value;
export const koreaStateBytes=value=>Buffer.from(JSON.stringify(order(value)));
export const koreaStateDigest=value=>createHash('sha256').update(value instanceof Uint8Array?value:koreaStateBytes(value)).digest('hex');
const same=(a,b)=>koreaStateDigest(a)===koreaStateDigest(b);
const time=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value));
const integer=value=>Number.isSafeInteger(value)&&value>=0;
const copy=value=>structuredClone(value);
const owner=value=>object(value)&&ID.test(value.runId??'')&&ID.test(value.attempt??'')&&REV.test(value.revision??'');
const empty=()=>({found:false,etag:null,sha256:null,value:null});
function storageReadFailure(cause){
  const error=Error('korea_state_read_failed'),value=cause?.storageDiagnostic;
  if(!object(value)||Object.keys(value).some(key=>!['method','area','attempts','httpStatus','transportCode'].includes(key))
    ||!['GET','HEAD','PUT','POST'].includes(value.method)||!['controls','lease','source','storage'].includes(value.area)
    ||!integer(value.attempts)||value.attempts>(value.area==='lease'&&['GET','HEAD'].includes(value.method)?6:3))return error;
  const status=Object.hasOwn(value,'httpStatus'),code=Object.hasOwn(value,'transportCode');
  if(status===code)return error;
  if(status&&(!Number.isInteger(value.httpStatus)||value.httpStatus<100||value.httpStatus>599))return error;
  if(code&&(typeof value.transportCode!=='string'||!/^(?:ECONNRESET|ETIMEDOUT|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT|UND_ERR_SOCKET|TIMEOUT|REQUEST_TIMEOUT|DEADLINE|UNCLASSIFIED)$/.test(value.transportCode)))return error;
  const diagnostic={method:value.method,area:value.area,attempts:value.attempts,
    ...(status?{httpStatus:value.httpStatus}:{transportCode:value.transportCode})};
  Object.defineProperty(error,'storageDiagnostic',{value:Object.freeze(diagnostic),enumerable:true});return error;
}

export function koreaGenerationRoot(value){
  const match=/^gen_korea_([1-9]\d*)_([1-9]\d*)$/.exec(typeof value==='string'?value:value?.generationId);
  need(match&&match.slice(1).every(id=>Number.isSafeInteger(Number(id))),'generation_id');
  return KOREA_STATE_ROOT+'runs/'+match[1]+'/'+match[2]+'/generation/';
}
export function validateKoreaGenerationReference(value){
  need(object(value)&&Object.keys(value).every(key=>['generationId','manifestSha256','sourceObservedAt','pricingAsOf','sourceRoot','receiptSha256','runtimeSha','sourceReceiptSha256','owner'].includes(key))
    &&SHA.test(value.manifestSha256??'')&&time(value.sourceObservedAt),'generation_reference');
  koreaGenerationRoot(value);
  if(value.pricingAsOf!==undefined)need(time(value.pricingAsOf),'generation_pricing_time');
  if(value.sourceRoot!==undefined)need(/^catalog\/market-rebuild\/v1\/korea\/runs\/[1-9]\d*\/[1-9]\d*\/source\/$/.test(value.sourceRoot),'generation_source_root');
  for(const key of ['receiptSha256','sourceReceiptSha256'])if(value[key]!==undefined)need(SHA.test(value[key]),'generation_'+key);
  if(value.runtimeSha!==undefined)need(REV.test(value.runtimeSha),'generation_runtime');
  if(value.owner!==undefined)need(owner(value.owner)&&value.generationId==='gen_korea_'+value.owner.runId+'_'+value.owner.attempt,'generation_owner');
  return copy(value);
}
function immutableBootstrapReference(value){
  value=validateKoreaGenerationReference(value);
  need(value.sourceRoot!==undefined&&SHA.test(value.receiptSha256??'')&&SHA.test(value.sourceReceiptSha256??'')
    &&REV.test(value.runtimeSha??'')&&owner(value.owner),'bootstrap_reference');
  return value;
}
function checkedBootstrapReplacement(candidate,predecessor){
  candidate=immutableBootstrapReference(candidate);predecessor=immutableBootstrapReference(predecessor);
  need(candidate.generationId!==predecessor.generationId,'bootstrap_generation');
  need(['sourceRoot','sourceReceiptSha256','runtimeSha','sourceObservedAt'].every(key=>candidate[key]===predecessor[key]),'bootstrap_source');
  need(!same(candidate.owner,predecessor.owner),'bootstrap_owner');
  return {candidate,predecessor};
}
/** A historical single replacement stays valid. A second predecessor exists
 * only for the exact independently audited gen7/gen5 lineage, never a general
 * chain. Return complete immutable references for retention and protection. */
export function validateKoreaSupersededBootstrapReferences(value){
  need(object(value),'bootstrap_intent');
  const immediate=Object.hasOwn(value,'supersededCandidate'),ancestor=Object.hasOwn(value,'supersededAncestor');
  if(!immediate){need(!ancestor,'bootstrap_lineage');return [];}
  need(value.transition==='publish'&&value.previous?.found===false&&value.previous.etag===null
    &&value.previous.sha256===null&&value.previous.value===null,'bootstrap_intent');
  const {candidate,predecessor}=checkedBootstrapReplacement(value.candidate,value.supersededCandidate);
  need(owner(value.owner)&&same(candidate.owner,value.owner),'bootstrap_owner');
  if(!ancestor)return [predecessor];
  const earlier=immutableBootstrapReference(value.supersededAncestor);
  need(isKoreaAuditedSellerBootstrapLineage(predecessor,earlier),'bootstrap_lineage');
  checkedBootstrapReplacement(candidate,earlier);
  return [predecessor,earlier];
}
function observation(value){
  need(object(value)&&typeof value.found==='boolean','observation');
  if(!value.found){need(value.etag===null&&value.sha256===null&&value.value===null,'absent_observation');return empty();}
  need(typeof value.etag==='string'&&/^"[^"\r\n]{1,250}"$/.test(value.etag)&&SHA.test(value.sha256??'')
    &&object(value.value)&&koreaStateDigest(value.value)===value.sha256,'observation');return copy(value);
}
function validate(name,value){
  need(object(value)&&value.version===1&&value.market==='korea'&&value.kind==='korea-'+name+'-v1','document');
  if(name==='lease'){
    need(integer(value.epoch)&&value.epoch>0&&owner(value.owner)&&NONCE.test(value.nonce??'')
      &&['held','released'].includes(value.status)&&time(value.expiresAt),'lease');
  }else if(name==='accepted'){
    need(integer(value.revision)&&value.revision>0&&time(value.acceptedAt)&&NONCE.test(value.publicationNonce??''),'accepted');
    validateKoreaGenerationReference(value.current);
    if(value.rollback!==null)validateKoreaGenerationReference(value.rollback);
    need(value.rollback===null||value.rollback.generationId!==value.current.generationId,'accepted_duplicate');
  }else{
    need(integer(value.revision)&&value.revision>0&&owner(value.owner)&&NONCE.test(value.nonce??'')
      &&NONCE.test(value.leaseNonce??'')&&integer(value.leaseEpoch)&&value.leaseEpoch>0
      &&['prepared','committed','aborted'].includes(value.status)&&['publish','rollback'].includes(value.transition)
      &&time(value.preparedAt),'intent');
    validateKoreaGenerationReference(value.candidate);const previous=observation(value.previous);
    if(previous.found)validate('accepted',previous.value);
    validateKoreaSupersededBootstrapReferences(value);
    if(value.status==='committed')need(SHA.test(value.acceptedSha256??'')&&time(value.resolvedAt),'intent_resolution');
    if(value.status==='aborted')need(time(value.resolvedAt),'intent_resolution');
  }
  return copy(value);
}

/** The adapter exposes conditional bytes only. All state paths are fixed Korea
 * keys. Unacknowledged writes are resolved by exact readback, never replayed. */
export function createKoreaState({storage,now=()=>new Date().toISOString()}={}){
  need(storage&&typeof storage.read==='function'&&typeof storage.write==='function'&&typeof now==='function','capabilities');
  const at=()=>{const value=now();need(time(value),'clock');return value;};
  const read=async name=>{
    need(Object.hasOwn(KOREA_STATE_KEYS,name),'scope');let raw;
    try{raw=await storage.read(KOREA_STATE_KEYS[name]);}catch(error){throw storageReadFailure(error);}
    need(object(raw)&&typeof raw.found==='boolean','storage_observation');
    if(!raw.found){need(raw.etag===null&&(raw.data===null||raw.data===undefined),'storage_absent');return empty();}
    need(raw.data instanceof Uint8Array&&raw.data.length>0&&raw.data.length<=512*1024,'document_size');
    let value;try{value=JSON.parse(Buffer.from(raw.data).toString('utf8'));}catch{throw Error('korea_state_json');}
    validate(name,value);need(koreaStateBytes(value).equals(Buffer.from(raw.data)),'canonical_document');
    return observation({found:true,etag:raw.etag,sha256:koreaStateDigest(raw.data),value});
  };
  const write=async(name,previous,value)=>{
    previous=observation(previous);validate(name,value);const bytes=koreaStateBytes(value);
    try{await storage.write(KOREA_STATE_KEYS[name],bytes,previous.found?{ifMatch:previous.etag}:{ifNoneMatch:'*'});}catch{}
    const result=await read(name);
    need(result.found&&result.sha256===koreaStateDigest(bytes),'write_not_committed');return result;
  };
  const assertLease=async(lease,{allowExpired=false}={})=>{
    lease=observation(lease);need(lease.found&&lease.value.status==='held','lease_required');
    const actual=await read('lease');
    need(actual.found&&actual.etag===lease.etag&&actual.sha256===lease.sha256&&actual.value.status==='held','lease_lost');
    need(allowExpired||Date.parse(actual.value.expiresAt)>Date.parse(at()),'lease_expired');return actual;
  };
  const acquireLease=async({previous,owner:who,nonce,expiresAt})=>{
    previous=observation(previous);const clock=Date.parse(at());
    need(owner(who)&&NONCE.test(nonce??'')&&time(expiresAt)&&Date.parse(expiresAt)>clock
      &&Date.parse(expiresAt)<=clock+KOREA_LEASE_MS,'lease_input');
    if(previous.found){validate('lease',previous.value);need(previous.value.status==='released'||Date.parse(previous.value.expiresAt)<=clock,'lease_busy');}
    return write('lease',previous,{version:1,kind:'korea-lease-v1',market:'korea',epoch:(previous.value?.epoch??0)+1,
      status:'held',owner:copy(who),nonce,expiresAt});
  };
  const renewLease=async({lease,expiresAt})=>{
    await assertLease(lease);const clock=Date.parse(at());need(time(expiresAt)&&Date.parse(expiresAt)>Date.parse(lease.value.expiresAt)
      &&Date.parse(expiresAt)<=clock+KOREA_LEASE_MS,'lease_extension');
    return write('lease',lease,{...lease.value,expiresAt});
  };
  const releaseLease=async({lease})=>{
    await assertLease(lease,{allowExpired:true});return write('lease',lease,{...lease.value,status:'released',expiresAt:at()});
  };
  const checkedPrevious=async previous=>{
    previous=observation(previous);const actual=await read('accepted');
    need(actual.found===previous.found&&actual.etag===previous.etag&&actual.sha256===previous.sha256,'accepted_changed');return actual;
  };
  const reserve=async({lease,previousAccepted,candidate,nonce,transition='publish'})=>{
    await assertLease(lease);candidate=validateKoreaGenerationReference(candidate);
    need(NONCE.test(nonce??'')&&['publish','rollback'].includes(transition),'reserve_input');
    const previous=await checkedPrevious(previousAccepted),prior=await read('intent');
    if(prior.value?.status==='prepared'){
      need(prior.value.nonce===nonce&&same(prior.value.owner,lease.value.owner)&&same(prior.value.candidate,candidate)
        &&same(prior.value.previous,previous),'unresolved_intent');return prior;
    }
    need(previous.value?.current.generationId!==candidate.generationId,'already_current');
    if(transition==='rollback')need(previous.value?.rollback&&same(previous.value.rollback,candidate),'rollback_reference');
    await assertLease(lease);
    return write('intent',prior,{version:1,kind:'korea-intent-v1',market:'korea',revision:(prior.value?.revision??0)+1,
      status:'prepared',transition,owner:copy(lease.value.owner),leaseNonce:lease.value.nonce,leaseEpoch:lease.value.epoch,
      nonce,previous,candidate,preparedAt:at()});
  };
  const checkedIntent=async intent=>{
    intent=observation(intent);need(intent.found,'intent_required');const actual=await read('intent');
    need(actual.found&&actual.etag===intent.etag&&actual.sha256===intent.sha256,'intent_changed');return actual;
  };
  const replacePreparedBootstrap=async({lease,intent,candidate,nonce,expectedCandidate})=>{
    lease=await assertLease(lease);intent=await checkedIntent(intent);const value=intent.value;
    need(value.status==='prepared'&&value.transition==='publish'&&!value.previous.found,'bootstrap_intent');
    const superseded=validateKoreaSupersededBootstrapReferences(value);
    need(superseded.length===0||superseded.length===1
      &&isKoreaAuditedSellerBootstrapLineage(value.candidate,superseded[0]),'bootstrap_already_replaced');
    expectedCandidate=immutableBootstrapReference(expectedCandidate);
    need(same(value.candidate,expectedCandidate),'bootstrap_predecessor');
    ({candidate}=checkedBootstrapReplacement(candidate,expectedCandidate));
    need(same(expectedCandidate.owner,value.owner)&&same(candidate.owner,lease.value.owner)
      &&!same(value.owner,lease.value.owner),'bootstrap_owner');
    need(NONCE.test(nonce??'')&&nonce!==value.nonce&&lease.value.nonce!==value.leaseNonce
      &&lease.value.epoch>value.leaseEpoch,'bootstrap_authority');
    await checkedPrevious(value.previous);
    // A new complete immutable generation replaces only this exact dormant
    // bootstrap intent. No accepted state is created, and no write is replayed.
    // Re-read every mutable authority immediately before the sole intent CAS.
    await checkedIntent(intent);await checkedPrevious(value.previous);await assertLease(lease);
    return write('intent',intent,{version:1,kind:'korea-intent-v1',market:'korea',revision:value.revision+1,
      status:'prepared',transition:'publish',owner:copy(lease.value.owner),leaseNonce:lease.value.nonce,leaseEpoch:lease.value.epoch,
      nonce,previous:value.previous,candidate,supersededCandidate:expectedCandidate,
      ...(superseded.length?{supersededAncestor:superseded[0]}:{}),preparedAt:at()});
  };
  async function finish({lease,intent,verification},recovering=false){
    await assertLease(lease);intent=await checkedIntent(intent);const value=intent.value;
    need(value.status==='prepared'||value.status==='committed','intent_terminal');
    need(recovering||same(value.owner,lease.value.owner)&&value.leaseNonce===lease.value.nonce&&value.leaseEpoch===lease.value.epoch,'intent_owner');
    need(verification?.verified===true&&verification.generationId===value.candidate.generationId
      &&verification.manifestSha256===value.candidate.manifestSha256,'publication_unverified');
    let accepted=await read('accepted');
    if(!(accepted.value?.publicationNonce===value.nonce&&same(accepted.value.current,value.candidate))){
      need(value.status==='prepared','committed_state_missing');await checkedPrevious(value.previous);await assertLease(lease);
      accepted=await write('accepted',value.previous,{version:1,kind:'korea-accepted-v1',market:'korea',revision:(value.previous.value?.revision??0)+1,
        publicationNonce:value.nonce,current:value.candidate,rollback:value.previous.value?.current??null,acceptedAt:at()});
    }
    // A late acknowledgement grants no authority to finish a lease that has
    // expired. The prepared intent remains recoverable from fresh observations.
    await assertLease(lease);
    if(value.status==='prepared')intent=await write('intent',intent,{...value,status:'committed',acceptedSha256:accepted.sha256,resolvedAt:at()});
    else need(value.acceptedSha256===accepted.sha256,'committed_state_changed');
    return {accepted,intent,completed:true,published:true,cleanupPending:true};
  }
  const commit=args=>finish(args,false);
  const reconcile=async({lease,intent,readPublished,verifyPublished})=>{
    need(typeof readPublished==='function'&&typeof verifyPublished==='function','reconciliation_capabilities');
    await assertLease(lease);intent=await checkedIntent(intent);
    if(intent.value.status==='aborted')return {completed:true,status:'aborted',intent,accepted:await read('accepted')};
    const published=await readPublished(),current=published?.current??published,candidate=intent.value.candidate;
    if(current?.generationId===candidate.generationId&&current.manifestSha256===candidate.manifestSha256){
      const verification=await verifyPublished({reference:candidate,published});
      return finish({lease,intent,verification},true);
    }
    const previous=intent.value.previous.value?.current;
    need(previous?current?.generationId===previous.generationId&&current.manifestSha256===previous.manifestSha256:current===null,'published_state_unknown');
    await checkedPrevious(intent.value.previous);
    return {completed:false,status:'activation_pending',intent,accepted:await read('accepted')};
  };
  const rollback=args=>reserve({...args,candidate:args.previousAccepted?.value?.rollback,transition:'rollback'});
  return Object.freeze({read,assertLease,acquireLease,renewLease,releaseLease,reserve,replacePreparedBootstrap,commit,reconcile,rollback});
}
