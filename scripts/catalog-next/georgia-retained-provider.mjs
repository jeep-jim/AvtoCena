import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl,nonGrantingPolicy} from './private-storage.mjs';

export const GEORGIA_RETAINED_SOURCE='myauto_georgia_list';
export const GEORGIA_INTERNAL_MANIFEST='catalog/internal/manifest.json';
export const GEORGIA_PUBLIC_MANIFEST='catalog/manifest.json';
const SOURCE=GEORGIA_RETAINED_SOURCE,INTERNAL=GEORGIA_INTERNAL_MANIFEST,PUBLIC=GEORGIA_PUBLIC_MANIFEST;
const MiB=1024**2,LIMIT=64*MiB,HOST='s3.regru.cloud',BUCKET='avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/';
const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('georgia_retained_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const sourceIds=new Set(['myauto_georgia_list','autopapa_georgia_open']);
const internalKey=key=>typeof key==='string'&&/^catalog\/internal\/offers\/myauto_georgia_list\/[A-Za-z0-9_-]{1,180}\.json$/.test(key);
const publicKey=key=>typeof key==='string'&&/^catalog\/generations\/[A-Za-z0-9_-]{1,180}\/offers\/georgia\/chunk-\d{4,}\.json$/.test(key);
const permitted=key=>key===INTERNAL||key===PUBLIC||internalKey(key)||publicKey(key);
function parse(bytes){try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_retained_json');}}
function identity(row){return object(row)&&row.market==='georgia'&&sourceIds.has(row.sourceId)
 &&typeof row.sourceOfferId==='string'&&row.sourceOfferId.length>0
 &&row.id===hash(row.sourceId+':'+row.sourceOfferId).slice(0,24)&&row.offerType==='fixed';}
function publicChunks(manifest){
 need(object(manifest)&&manifest.version===2&&typeof manifest.generationId==='string'
  &&/^[A-Za-z0-9_-]{1,180}$/.test(manifest.generationId)&&object(manifest.markets)&&iso(manifest.updatedAt),'public_manifest');
 const entry=manifest.markets.georgia;if(entry===undefined)return {entry:null,keys:[]};
 need(object(entry)&&natural(entry.count)&&iso(entry.updatedAt)&&Array.isArray(entry.chunks),'public_entry');
 const keys=entry.chunks.map(chunk=>{
  need(typeof chunk==='string','public_chunk');
  const key=chunk.startsWith('catalog/')?chunk:'catalog/generations/'+manifest.generationId+'/offers/georgia/'+chunk+'.json';
  need(publicKey(key),'public_chunk');return key;
 });
 need(new Set(keys).size===keys.length,'public_chunk_duplicate');return {entry,keys};
}
function internalChunks(manifest){
 need(object(manifest)&&object(manifest.sources)&&iso(manifest.updatedAt),'internal_manifest');
 const entry=manifest.sources[SOURCE];if(entry===undefined)return {entry:null,keys:[]};
 need(object(entry)&&natural(entry.count)&&iso(entry.updatedAt)&&Array.isArray(entry.chunks)
  &&entry.chunks.every(internalKey)&&new Set(entry.chunks).size===entry.chunks.length,'internal_entry');
 return {entry,keys:[...entry.chunks]};
}

/** Private GET-only reader. Even a hostile manifest cannot request a supplier,
 * another market, listing API, arbitrary object, mutation, or redirect. The
 * read coordinator below additionally admits only exact manifest references. */
export function createGeorgiaRetainedReader({environment=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 for(const [key,value]of Object.entries({YC_OBJECT_STORAGE_ENDPOINT:'https://'+HOST,YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:BUCKET,YC_OBJECT_STORAGE_PREFIX:PREFIX}))need(environment[key]===value,'configuration');
 const accessKeyId=environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,secretAccessKey=environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 need(typeof accessKeyId==='string'&&accessKeyId.length>0&&typeof secretAccessKey==='string'&&secretAccessKey.length>0,'credentials');
 let owner,policy,checked=false,requests=0;
 const get=async(key,query={},limit=LIMIT)=>{
  need(key===null||permitted(key),'read_scope');const signed=signRawGcS3Request({method:'GET',host:HOST,
   path:'/'+BUCKET+(key===null?'':'/'+PREFIX+key),query,region:'us-east-1',accessKeyId,secretAccessKey,at:now()});
  const url='https://'+HOST+signed.canonicalPath+(signed.canonicalQuery?'?'+signed.canonicalQuery:'');
  let response;
  try{requests++;response=await fetcher(url,{method:'GET',headers:signed.headers,credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});}
  catch{throw Error('georgia_retained_transport');}
  need(response&&!response.redirected&&(!response.url||response.url===url)&&[200,404].includes(response.status),'http');
  const parts=[];let size=0;
  for await(const part of response.body??[]){size+=part.byteLength;need(size<=limit,'body_size');parts.push(Buffer.from(part));}
  let body=Buffer.concat(parts,size);const encoding=response.headers.get('content-encoding')||'identity';
  need(['identity','gzip'].includes(encoding),'encoding');
  if(encoding==='gzip'&&body[0]===0x1f&&body[1]===0x8b)body=gunzipSync(body,{maxOutputLength:limit});
  const length=response.headers.get('content-length');
  if(encoding==='identity'&&length!==null)need(/^\d+$/.test(length)&&Number(length)===body.length,'body_incomplete');
  need(body.length<=limit,'body_size');return {status:response.status,body,etag:response.headers.get('etag')};
 };
 return Object.freeze({
  async assertPrivateBucket(){checked=false;const acl=await get(null,{acl:''},65536);need(acl.status===200,'bucket_acl');
   const nextOwner=privateOwnerAcl(acl.body.toString()),rawPolicy=await get(null,{policy:''},65536),nextPolicy=nonGrantingPolicy(rawPolicy.status,rawPolicy.body.toString());
   need(owner===undefined||owner===nextOwner&&policy===nextPolicy,'privacy_changed');owner=nextOwner;policy=nextPolicy;checked=true;return {verified:true};},
  async read(key){need(checked&&permitted(key),'read_scope');const acl=await get(key,{acl:''},65536);
   if(acl.status===404){const value=await get(key);need(value.status===404,'absence_changed');return null;}
   need(privateOwnerAcl(acl.body.toString())===owner,'object_acl');const value=await get(key);
   need(value.status===200&&/^"[^"\x00-\x20\x7f]{1,250}"$/.test(value.etag??'')&&value.body.length>0,'object');
   return {bytes:value.body,etag:value.etag};},
  getRequestCount:()=>requests,
 });
}

/** A published baseline is separate from the private source reserve. No missing
 * or failed read is converted to zero. All selected bytes are replayed and the
 * two manifest projections rechecked before any rows can be returned. */
export async function captureGeorgiaRetainedMyAuto({storage,assertAuthority=async()=>{},now=()=>new Date().toISOString()}={}){
 need(storage&&typeof storage.read==='function'&&typeof storage.assertPrivateBucket==='function','capability');
 const authority=async()=>need(await assertAuthority()!==false,'authority');
 await authority();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
 const observed=new Map(),allowed=new Set([INTERNAL,PUBLIC]);
 const read=async key=>{need(allowed.has(key)&&permitted(key),'unreferenced_key');await authority();
  const value=await storage.read(key);need(value===null||value.bytes instanceof Uint8Array&&value.bytes.length>0&&value.bytes.length<=LIMIT
   &&typeof value.etag==='string','read_result');return value===null?null:{bytes:Buffer.from(value.bytes),etag:value.etag,sha256:hash(value.bytes),value:parse(value.bytes)};};
 for(const key of [INTERNAL,PUBLIC])observed.set(key,await read(key));
 const internal=observed.get(INTERNAL),published=observed.get(PUBLIC);
 const internalBinding=internal?internalChunks(internal.value):{entry:null,keys:[]};
 const publicBinding=published?publicChunks(published.value):{entry:null,keys:[]};
 const internalRows=new Map(),publishedRows=[],publicIds=new Set();
 for(const key of internalBinding.keys){allowed.add(key);const value=await read(key);need(value&&Array.isArray(value.value),'internal_chunk_missing');observed.set(key,value);
  for(const row of value.value){need(identity(row)&&row.sourceId===SOURCE&&!internalRows.has(row.id),'internal_identity');internalRows.set(row.id,row);}}
 need(internalRows.size===(internalBinding.entry?.count??0),'internal_count');
 for(const key of publicBinding.keys){allowed.add(key);const value=await read(key);need(value&&Array.isArray(value.value),'public_chunk_missing');observed.set(key,value);
  for(const row of value.value){need(identity(row)&&!publicIds.has(row.id),'public_identity');publicIds.add(row.id);if(row.sourceId===SOURCE)publishedRows.push(row);}}
 need(publicIds.size===(publicBinding.entry?.count??0),'public_count');
 // Immutable generation chunks must remain byte-identical. Unrelated market
 // activity may change the shared manifests, never the selected provider/market.
 for(const [key,first]of observed){const after=await read(key);
  if(first===null){need(after===null,'baseline_changed');continue;}
  need(after!==null,'baseline_changed');
  if(key===INTERNAL)need(JSON.stringify(internalChunks(after.value))===JSON.stringify(internalBinding),'baseline_changed');
  else if(key===PUBLIC){const next=publicChunks(after.value);need(JSON.stringify(next)===JSON.stringify(publicBinding),'baseline_changed');}
  else need(first.etag===after.etag&&first.sha256===after.sha256&&first.bytes.equals(after.bytes),'baseline_changed');
 }
 await authority();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
 const missingInternal=publishedRows.filter(row=>!internalRows.has(row.id)).length;
 const dates=publishedRows.map(row=>row.operational?.savedSourceObservedAt).filter(iso);
 const providerObservedAt=dates.length===publishedRows.length&&dates.length>0&&new Set(dates).size===1?dates[0]:null;
 const snapshotRowsSha256=hash(json(publishedRows));
 const pins=[...observed].filter(([,v])=>v!==null).map(([key,v])=>({key,bytes:v.bytes.length,sha256:v.sha256}));
 const summary={version:1,kind:'georgia-retained-myauto-availability-v1',checkedAt:now(),sourceId:SOURCE,
  completed:true,privateBucketVerified:true,baselineStable:true,publishedManifestPresent:published!==null,
  publishedGeorgiaPresent:publicBinding.entry!==null,internalProviderPresent:internalBinding.entry!==null,
  publishedGeorgiaRows:publicIds.size,publishedProviderRows:publishedRows.length,internalProviderRows:internalRows.size,
  publishedProviderMissingInternal:missingInternal,publishedMarketUpdatedAt:publicBinding.entry?.updatedAt??null,
  internalProviderUpdatedAt:internalBinding.entry?.updatedAt??null,providerObservedAt,
  publishedManifestSha256:published?.sha256??null,internalManifestSha256:internal?.sha256??null,
  publishedMarketEntrySha256:publicBinding.entry?hash(json(publicBinding.entry)):null,
  retainedRowsSha256:snapshotRowsSha256,objectInventorySha256:hash(json(pins)),objectCount:pins.length,
  availability:published===null?'published_manifest_absent':publicBinding.entry===null?'published_georgia_absent':publishedRows.length?'published_provider_available':'published_provider_empty',
  completeUpstreamSourceProven:false,publicationAuthority:false,withdrawalAuthority:false,storageWrites:0,sourceRequests:0,officialFxRequests:0};
 return {summary,retainedRows:publishedRows,internalRows:[...internalRows.values()],objects:[...observed].filter(([,v])=>v!==null)
  .map(([key,v])=>({key,bytes:Buffer.from(v.bytes),etag:v.etag,sha256:v.sha256}))};
}
