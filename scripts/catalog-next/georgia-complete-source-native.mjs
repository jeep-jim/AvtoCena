import fs from 'node:fs/promises';
import path from 'node:path';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {collectCompleteGeorgiaSavedSource,enumerateCompleteGeorgiaSourceObjects} from './georgia-complete-source.mjs';
import {safeGeorgiaSourceStorageDiagnostic,safeGeorgiaSourceImmutableDiagnostic} from './georgia-source-immutable-write.mjs';

const IDS=['autopapa_georgia_open','myauto_georgia_list'];
const need=(value,code)=>{if(!value)throw Error('georgia_complete_native_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function autoPapaHost(args){
  const {openAutoPapaProviderSsh,createAutoPapaProviderRequest}=await import('./georgia-autopapa-provider-ssh.mjs');
  const session=await openAutoPapaProviderSsh(args);return {request:createAutoPapaProviderRequest(session),close:()=>session.close()};
}
async function myAutoHost(args){
  const {openMyAutoSourceSsh,createMyAutoSourceRequest}=await import('./georgia-myauto-source-ssh.mjs');
  const session=await openMyAutoSourceSsh(args);return {request:createMyAutoSourceRequest(session),close:()=>session.close()};
}
const safe=error=>/^(?:georgia_complete_source|georgia_complete_native|georgia_source_immutable|georgia_provider_capture|georgia_autopapa_provider|georgia_autopapa_html|georgia_myauto_source|georgia_myauto_html|parser_source_storage)_[a-z0-9_]{1,100}$/.test(error?.message??'')?error.message:'georgia_complete_native_capture_failed';

/** Native controller owns the real run identity, private storage and owner
 * guards. This adapter creates only narrow fixed-source SSH sessions; root
 * never supplies a provider URL, source cookie or arbitrary host command. */
export async function collectCompleteGeorgiaSource({root,directory,privateKey,identity,storage,createProviderStorage,assertAuthority,signal,
  openAutoPapaHost=autoPapaHost,openMyAutoHost=myAutoHost,now,pause,onProgress=async()=>{},
  collect=collectCompleteGeorgiaSavedSource,enumerate=enumerateCompleteGeorgiaSourceObjects}={}){
  need(typeof root==='string'&&path.isAbsolute(root)&&typeof directory==='string'&&path.isAbsolute(directory)
    &&await fs.realpath(root)===root&&await fs.realpath(directory)===directory,'directories');
  const stat=await fs.lstat(directory);need(stat.isDirectory()&&!stat.isSymbolicLink()&&(stat.mode&0o777)===0o700,'directory_mode');
  need(typeof privateKey==='string'&&privateKey.length>0&&typeof createProviderStorage==='function'&&typeof assertAuthority==='function'
    &&typeof openAutoPapaHost==='function'&&typeof openMyAutoHost==='function'&&typeof onProgress==='function','capabilities');
  const sourceRoot=parserSourceRoot('georgia',identity);need(storage?.root===sourceRoot&&typeof storage.assertPrivateBucket==='function','storage');
  const hosts=new Map(),children=new Map(),directories=[],closed=new Set(),counts=Object.fromEntries(IDS.map(id=>[id,0]));
  const stop=new AbortController(),captureSignal=signal?AbortSignal.any([signal,stop.signal]):stop.signal,cleanupFailures=[];
  let hostSessions=0,providerResponses=0,result,error,failure;
  const stats=()=>({sourceRequests:Object.values(counts).reduce((sum,n)=>sum+n,0),providerRequests:Object.values(counts).reduce((sum,n)=>sum+n,0),
    providerResponses,providerRequestCounts:{...counts},hostSessions,sourceRoots:[sourceRoot,...IDS.map(id=>parserProviderSourceRoot('georgia',identity,id))]});
  const active=()=>{if(failure)throw failure;captureSignal.throwIfAborted();};
  const fail=cause=>{failure??=cause instanceof Error?cause:Error('georgia_complete_native_capture_failed');if(!stop.signal.aborted)stop.abort(failure);return failure;};
  const guard=async id=>{active();need(IDS.includes(id),'source');need(await assertAuthority(id)!==false,'owner_disabled');active();return true;};
  try{
    for(const id of IDS)await guard(id);await storage.assertPrivateBucket();
    const create=async reference=>{
      need(reference&&IDS.includes(reference.sourceId)&&same(reference.identity,identity)
        &&reference.sourceRoot===parserProviderSourceRoot('georgia',identity,reference.sourceId)&&!children.has(reference.sourceId),'provider_scope');
      await guard(reference.sourceId);const child=await createProviderStorage(reference);active();
      need(child?.root===reference.sourceRoot&&typeof child.assertPrivateBucket==='function'&&typeof child.read==='function'&&typeof child.create==='function','provider_storage');
      await child.assertPrivateBucket();await guard(reference.sourceId);children.set(reference.sourceId,child);return child;
    };
    const request=async(sourceId,url,options)=>{
      active();const child=children.get(sourceId);need(child&&IDS.includes(sourceId),'request_source');await child.assertPrivateBucket();active();
      let host=hosts.get(sourceId);
      if(!host){const sub=await fs.mkdtemp(path.join(directory,sourceId===IDS[0]?'autopapa-':'myauto-'));await fs.chmod(sub,0o700);directories.push(sub);
        const factory=sourceId===IDS[0]?openAutoPapaHost:openMyAutoHost;hostSessions++;
        host=await factory({root,directory:sub,privateKey,identity:structuredClone(identity),sourceId});
        need(host&&typeof host.request==='function'&&typeof host.close==='function','host_capability');hosts.set(sourceId,host);active();
        // Session startup is a wait boundary. Refresh both gates immediately
        // before handing the source its first request.
        await child.assertPrivateBucket();
      }
      await guard(sourceId);active();options?.signal?.throwIfAborted();
      counts[sourceId]++;const response=await host.request(url,{...options,signal:options?.signal?AbortSignal.any([captureSignal,options.signal]):captureSignal});providerResponses++;return response;
    };
    const source=await collect({identity,storage,createProviderStorage:create,request,requestAuthorized:request,assertAuthority:guard,
      signal:captureSignal,onFatal:fail,now,pause,
      onProgress:async progress=>onProgress({...progress,...stats()})});
    need(source?.captureComplete===true&&source.marketCoverageComplete===true&&same(source.identity,identity)&&source.sourceRoot===sourceRoot
      &&Array.isArray(source.providerReferences)&&source.providerReferences.length===2&&source.providerReferences.every((reference,index)=>
        reference.sourceId===IDS[index]&&same(reference.identity,identity)&&reference.sourceRoot===parserProviderSourceRoot('georgia',identity,IDS[index])),'complete_result');
    const inventory=await enumerate({identity,storage,expectedCollectionSha256:source.collection.sha256,openProviderStorage:async reference=>{
      need(same(reference,source.providerReferences.find(row=>row.sourceId===reference.sourceId)),'inventory_reference');const child=children.get(reference.sourceId);
      need(child?.root===reference.sourceRoot,'inventory_storage');return {root:child.root,read:(...args)=>child.read(...args),assertPrivateBucket:(...args)=>child.assertPrivateBucket(...args)};}});
    need(inventory?.deletionAuthority===false&&inventory.collectionSha256===source.collection.sha256&&same(inventory.providerReferences,source.providerReferences),'inventory_result');
    for(const id of IDS)await guard(id);result={source,...stats(),inventory};
  }catch(cause){const first=fail(cause);error=Error(safe(first));
    const storageDiagnostic=safeGeorgiaSourceStorageDiagnostic(first.storageDiagnostic),immutableDiagnostic=safeGeorgiaSourceImmutableDiagnostic(first.immutableDiagnostic);
    if(storageDiagnostic)Object.defineProperty(error,'storageDiagnostic',{value:storageDiagnostic,enumerable:true});
    if(immutableDiagnostic)Object.defineProperty(error,'immutableDiagnostic',{value:immutableDiagnostic,enumerable:true});}
  finally{
    for(const [id,host]of hosts){if(closed.has(id))continue;closed.add(id);try{await host.close();}catch{cleanupFailures.push('host_close');error??=Error('georgia_complete_native_close_failed');}}
    for(const sub of directories)try{await fs.rm(sub,{recursive:true,force:true});}catch{cleanupFailures.push('directory_remove');error??=Error('georgia_complete_native_cleanup_failed');}
  }
  if(error){const report=Object.freeze({...stats(),...(cleanupFailures.length?{cleanupFailures:[...cleanupFailures]}:{})});Object.defineProperty(error,'captureDiagnostics',{value:report,enumerable:true});
    Object.defineProperty(error,'report',{value:report,enumerable:true});throw error;}return result;
}
