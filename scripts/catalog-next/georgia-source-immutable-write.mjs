import {createHash} from 'node:crypto';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';

const ROUTES=Object.freeze({autopapa_georgia_open:'autopapa-list',myauto_georgia_list:'myauto-list'});
const TRANSPORT=new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
 'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','TIMEOUT','DEADLINE','UNCLASSIFIED']);
const RETRY_HTTP=new Set([408,500,502,503,504]);
const KINDS=new Set(['invocation','collection','raw','receipt']);
const PHASES=new Set(['privacy','authority','create','readback','pause','deadline','cancelled','complete']);
const READBACKS=new Set(['not_started','absent','equal','conflict','failed']);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_source_immutable_'+code);};

function plain(value){
 if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return null;
 const descriptors=Object.getOwnPropertyDescriptors(value);
 if(Object.values(descriptors).some(row=>!Object.hasOwn(row,'value')))return null;
 return Object.fromEntries(Object.entries(descriptors).map(([key,row])=>[key,row.value]));
}

/** Finite source-adapter facts only. No key, URL, body, raw cause or arbitrary
 * error text may enter the native result through this boundary. */
export function safeGeorgiaSourceStorageDiagnostic(value){
 try{
  const row=plain(value);
  if(!row||Object.keys(row).some(key=>!['method','area','part','attempts','httpStatus','transportCode'].includes(key))
   ||!['GET','PUT'].includes(row.method)||!['bucket','source'].includes(row.area)
   ||!['acl','policy','body'].includes(row.part)||!natural(row.attempts)||row.attempts>3)return null;
  if(row.area==='bucket'&&(row.method!=='GET'||!['acl','policy'].includes(row.part))
   ||row.area==='source'&&row.part==='policy'
   ||row.method==='PUT'&&(row.area!=='source'||row.part!=='body'||row.attempts>1))return null;
  const status=Object.hasOwn(row,'httpStatus'),code=Object.hasOwn(row,'transportCode');
  if(status===code||status&&(!Number.isInteger(row.httpStatus)||row.httpStatus<100||row.httpStatus>599)
   ||code&&!TRANSPORT.has(row.transportCode))return null;
  return Object.freeze({method:row.method,area:row.area,part:row.part,attempts:row.attempts,
   ...(status?{httpStatus:row.httpStatus}:{transportCode:row.transportCode})});
 }catch{return null;}
}

export function safeGeorgiaSourceImmutableDiagnostic(value){
 try{
  const row=plain(value),keys=['version','objectKind','phase','writeAttempts','readbacks','confirmedAbsences',
   'writeAcknowledged','readback','writeDiagnostic','readDiagnostic'];
  if(!row||Object.keys(row).length!==keys.length||!keys.every(key=>Object.hasOwn(row,key))
   ||row.version!==1||!KINDS.has(row.objectKind)||!PHASES.has(row.phase)||!natural(row.writeAttempts)||row.writeAttempts>2
   ||!natural(row.readbacks)||row.readbacks>3||!natural(row.confirmedAbsences)||row.confirmedAbsences>row.readbacks
   ||typeof row.writeAcknowledged!=='boolean'||!READBACKS.has(row.readback))return null;
  const write=row.writeDiagnostic===null?null:safeGeorgiaSourceStorageDiagnostic(row.writeDiagnostic);
  const read=row.readDiagnostic===null?null:safeGeorgiaSourceStorageDiagnostic(row.readDiagnostic);
  if(row.writeDiagnostic!==null&&(!write||write.method!=='PUT')
   ||row.readDiagnostic!==null&&(!read||read.method!=='GET'))return null;
  return Object.freeze({...row,writeDiagnostic:write,readDiagnostic:read});
 }catch{return null;}
}

const diagnosticFrom=error=>{
 try{return safeGeorgiaSourceStorageDiagnostic(Object.getOwnPropertyDescriptor(error,'storageDiagnostic')?.value);}catch{return null;}
};
const messageFrom=error=>{
 try{return Object.getOwnPropertyDescriptor(error,'message')?.value;}catch{return null;}
};
const retryable=(error,diagnostic)=>{
 if(diagnostic?.method!=='PUT'||diagnostic.area!=='source'||diagnostic.part!=='body'||diagnostic.attempts!==1)return false;
 const message=messageFrom(error);
 return ['parser_source_storage_transport','parser_source_storage_incomplete'].includes(message)
  &&diagnostic.transportCode!=='UNCLASSIFIED'&&TRANSPORT.has(diagnostic.transportCode)
  ||message==='parser_source_storage_create'&&RETRY_HTTP.has(diagnostic.httpStatus);
};

function scope(identity,sourceId,storage,key){
 const root=sourceId===null?parserSourceRoot('georgia',identity):parserProviderSourceRoot('georgia',identity,sourceId);
 need(storage?.root===root&&typeof key==='string'&&key.startsWith(root),'scope');
 const tail=key.slice(root.length);
 if(tail==='invocation.json')return 'invocation';
 if(tail==='collection.json')return 'collection';
 if(sourceId===null){const retained=/^(raw|response-receipts)\/retained-myauto\/([1-9]\d*)\.(bin|json)$/.exec(tail);
  need(retained&&Number.isSafeInteger(Number(retained[2]))&&String(Number(retained[2]))===retained[2]
   &&(retained[1]==='raw'?retained[3]==='bin':retained[3]==='json'),'scope');return retained[1]==='raw'?'raw':'receipt';}
 need(sourceId!==null&&Object.hasOwn(ROUTES,sourceId),'scope');
 const match=/^(raw|response-receipts)\/([a-z-]+)\/([1-9]\d*)\.(bin|json)$/.exec(tail);
 need(match&&match[2]===ROUTES[sourceId]&&Number.isSafeInteger(Number(match[3]))&&String(Number(match[3]))===match[3]
  &&(match[1]==='raw'?match[4]==='bin':match[4]==='json'),'scope');
 return match[1]==='raw'?'raw':'receipt';
}

/** A storage-only recovery of one exact native source object. The original
 * private adapter still performs one PUT per call. A second conditional call
 * is possible only after a known transient failure and two successful absent
 * reads (the adapter requires object ACL=404 AND body=404 for each null).
 * Source requests, key/byte changes, overwrites and generic storage are absent.
 * All production wrappers must forward the supplied deadline to actual I/O. */
export async function createAndVerifyGeorgiaSourceImmutable({identity,sourceId=null,storage,key,bytes,assertAuthority,
 clock=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),deadlineAt,signal}={}){
 const objectKind=scope(identity,sourceId,storage,key);
 need(typeof storage.assertPrivateBucket==='function'&&typeof storage.read==='function'&&typeof storage.create==='function'
  &&typeof assertAuthority==='function'&&typeof clock==='function'&&typeof pause==='function','capabilities');
 need(bytes instanceof Uint8Array&&bytes.byteLength<=64*1024**2&&(bytes.byteLength>0||objectKind==='raw'),'bytes');
 need(deadlineAt===undefined||Number.isSafeInteger(deadlineAt)&&deadlineAt>0,'deadline_input');
 need(signal===undefined||signal instanceof AbortSignal,'signal');
 const expected=Buffer.from(bytes),sha256=hash(expected),started=clock();need(natural(started),'clock');
 const deadline=Math.min(started+180000,deadlineAt??Infinity),options=Object.freeze({deadlineAt:deadline,...(signal?{signal}:{})});
 let lastClock=started,writeAttempts=0,readbacks=0,confirmedAbsences=0,writeAcknowledged=false,readback='not_started';
 let writeDiagnostic=null,readDiagnostic=null,writeError=null,hadWriteFailure=false;
 const diagnostic=phase=>safeGeorgiaSourceImmutableDiagnostic({version:1,objectKind,phase,writeAttempts,readbacks,
  confirmedAbsences,writeAcknowledged,readback,writeDiagnostic,readDiagnostic});
 const fail=(code,phase,cause)=>{
  const error=Error('georgia_source_immutable_'+code),observed=diagnosticFrom(cause);
  if(observed?.method==='GET')readDiagnostic=observed;
  const selected=observed??writeDiagnostic??readDiagnostic;
  if(selected)Object.defineProperty(error,'storageDiagnostic',{value:selected,enumerable:true});
  Object.defineProperty(error,'immutableDiagnostic',{value:diagnostic(phase),enumerable:true});throw error;
 };
 const budget=()=>{
  if(signal?.aborted)fail('cancelled','cancelled');
  const now=clock();if(!natural(now)||now<lastClock)fail('clock','deadline');lastClock=now;
  if(now>=deadline)fail('deadline','deadline');return deadline-now;
 };
 const privacy=async()=>{budget();try{await storage.assertPrivateBucket(options);}catch(error){fail('privacy','privacy',error);}budget();};
 const authority=async()=>{budget();try{if(await assertAuthority()===false)fail('authority','authority');}
  catch(error){fail('authority','authority',error);}budget();};
 const create=async()=>{
  // writeDiagnostic retains the most recent finite failed-write observation;
  // writeAcknowledged describes the latest conditional create independently.
  budget();writeAcknowledged=false;writeError=null;
  const guarded=typeof storage.createAuthorized==='function';if(!guarded)await authority();
  budget();writeAttempts++;
  try{
   if(guarded)await storage.createAuthorized(key,Buffer.from(expected),{ifNoneMatch:'*'},options);
   else await storage.create(key,Buffer.from(expected),{ifNoneMatch:'*'},options);
   writeAcknowledged=true;
  }catch(error){
   // A guarded callback's owner/native refusal must not be swallowed as an
   // ambiguous storage acknowledgement. The real source adapter always uses
   // its own finite error namespace for an attempted storage operation.
   if(guarded&&!(typeof messageFrom(error)==='string'&&/^parser_source_storage_[a-z_]+$/.test(messageFrom(error))))throw error;
   writeError=error;writeDiagnostic=diagnosticFrom(error)??writeDiagnostic;hadWriteFailure=true;
  }
  budget();
 };
 const observe=async()=>{
  budget();need(readbacks<3,'readback_limit');readbacks++;readDiagnostic=null;
  let actual;try{actual=await storage.read(key,options);}catch(error){readback='failed';fail('readback_failed','readback',error);}
  budget();
  if(actual===null){readback='absent';confirmedAbsences++;return null;}
  if(!(actual instanceof Uint8Array)){readback='failed';fail('readback_shape','readback');}
  const saved=Buffer.from(actual);
  if(!saved.equals(expected)||hash(saved)!==sha256){readback='conflict';fail('readback_conflict','readback');}
  readback='equal';return saved;
 };
 const complete=data=>({data,sha256,bytes:expected.length,writeAttempts,readbacks,recovered:hadWriteFailure||writeAttempts>1,
  immutableDiagnostic:diagnostic('complete'),...(writeDiagnostic?{storageDiagnostic:writeDiagnostic}:{})});
 await privacy();await create();let saved=await observe();if(saved!==null)return complete(saved);
 if(writeAcknowledged||!retryable(writeError,writeDiagnostic))fail('readback_missing','create');
 if(budget()<=250)fail('deadline','deadline');
 try{await pause(250);}catch(error){fail('pause','pause',error);}budget();
 await privacy();saved=await observe();if(saved!==null)return complete(saved);
 await create();saved=await observe();if(saved!==null)return complete(saved);
 fail('readback_missing','create');
}
