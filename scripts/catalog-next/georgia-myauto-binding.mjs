import {createHash} from 'node:crypto';
import {parserSourceRoot} from './parser-source-storage.mjs';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_SOURCE_ID,MYAUTO_MODERN_SCOPE_SHA256,MYAUTO_MODERN_NO_AUTHORITY}
  from './georgia-myauto-modern-scope.mjs';
import {openMyAutoModernObservation} from './georgia-myauto-modern-observation.mjs';
import {analyzeMyAutoListingBindings} from './georgia-myauto-binding-analysis.mjs';

const SOURCE_JSON='{"identity":{"runId":"47551690949","attempt":"1","revision":"34f74255a84c890ceb1742315937e3dfa0bbf57c"},"sourceRoot":"catalog/market-rebuild/v1/georgia/runs/47551690949/1/source/","collection":{"key":"catalog/market-rebuild/v1/georgia/runs/47551690949/1/source/collection.json","bytes":1883,"sha256":"1b711c5cfbe65485ea16208176411a2e9143187d9506d4c796231b6af7b9b87f"},"main":{"resourceId":"main-script","sequence":4,"bytes":9187509,"sha256":"b3233567120d6227d8a20c3b045e8851c8b16c2d69d70ce94898fd3d00d5eba3"}}';
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
export const MYAUTO_BINDING_SAVED_SOURCE=freeze(JSON.parse(SOURCE_JSON));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_binding_'+code);};

/** Reopen the fixed, already retained four-resource observation. This function
 * receives no provider transport, mutation, host or alternate-source authority. */
export async function discoverSavedMyAutoListingBindings({storage,assertAuthority}={}){
 const pin=MYAUTO_BINDING_SAVED_SOURCE;
 need(storage?.root===pin.sourceRoot&&parserSourceRoot('georgia',pin.identity)===pin.sourceRoot
  &&typeof storage.read==='function'&&typeof storage.assertPrivateBucket==='function'&&typeof assertAuthority==='function','capabilities');
 const allowed=new Set(['invocation.json','collection.json',...MYAUTO_MODERN_RESOURCES.flatMap(row=>[
  'raw/myauto-list/'+row.sequence+'.bin','response-receipts/myauto-list/'+row.sequence+'.json'])].map(tail=>pin.sourceRoot+tail));
 const observed=new Map();
 const guard=async()=>need(await assertAuthority(MYAUTO_MODERN_SOURCE_ID)!==false,'authority');
 const readonly={root:pin.sourceRoot,assertPrivateBucket:async()=>{
  await guard();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');await guard();return {verified:true};
 },read:async key=>{
  need(allowed.has(key),'read_scope');await guard();const value=await storage.read(key);
  need(value===null||value instanceof Uint8Array,'read_shape');
  if(value!==null){const actual={bytes:value.length,sha256:hash(value)},previous=observed.get(key);
   need(!previous||same(previous,actual),'saved_object_changed');observed.set(key,actual);}
  await guard();return value===null?null:Buffer.from(value);
 }};
 await readonly.assertPrivateBucket();
 const reopened=await openMyAutoModernObservation({identity:pin.identity,storage:readonly,expectedCollection:pin.collection,assertAuthority:guard});
 need(reopened?.observationComplete===true&&same(reopened.identity,pin.identity)&&same(reopened.collection,pin.collection)
  &&reopened.diagnosticOnly===true&&reopened.sourceCompleteness===false&&reopened.publicationAuthority===false
  &&reopened.withdrawalAuthority===false&&reopened.observations?.length===4,'observation_binding');
 need(reopened.observations.every((row,index)=>row.resourceId===MYAUTO_MODERN_RESOURCES[index].resourceId
  &&row.resourceSequence===index+1&&row.httpStatus===200&&row.failure===null),'observation_status');
 const main=reopened.observations[3],key=pin.sourceRoot+'raw/myauto-list/4.bin';
 need(main.resourceId===pin.main.resourceId&&main.resourceSequence===pin.main.sequence&&main.bytes===pin.main.bytes
  &&main.rawSha256===pin.main.sha256&&main.requestUrl===MYAUTO_MODERN_RESOURCES[3].url
  &&main.resourceKind==='javascript'&&['identity','missing'].includes(main.contentEncoding),'main_binding');
 const bytes=await readonly.read(key);
 need(bytes!==null&&bytes.length===pin.main.bytes&&hash(bytes)===pin.main.sha256,'main_changed');
 need(observed.size===allowed.size&&[...allowed].every(value=>observed.has(value)),'inventory');
 await guard();const analysis=analyzeMyAutoListingBindings({bytes});await guard();
 need(analysis&&typeof analysis==='object'&&!Array.isArray(analysis)&&analysis.evaluatedScripts===0
  &&(analysis.providerRequests===undefined||analysis.providerRequests===0),'analysis');
 const result={version:1,kind:'georgia-saved-myauto-listing-bindings-v1',...MYAUTO_MODERN_NO_AUTHORITY,
  providerRequests:0,evaluatedScripts:0,scopeSha256:MYAUTO_MODERN_SCOPE_SHA256,
  sourceReference:{identity:pin.identity,sourceRoot:pin.sourceRoot,collection:pin.collection},
  sourceObservedAt:main.observedAt,verifiedObjects:observed.size,main:{...pin.main},analysis};
 need(Buffer.byteLength(JSON.stringify(result))<=512*1024,'report_size');return result;
}
