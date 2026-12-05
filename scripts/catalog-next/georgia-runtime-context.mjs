import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {georgiaPricingLinkedInputs,georgiaPricingStoredRates,checkedGeorgiaBundledKnowledge} from './georgia-pricing-context.mjs';

const HOST='s3.regru.cloud',BUCKET='avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/';
const MiB=1024**2,SHA=/^[a-f0-9]{64}$/,REV=/^[a-f0-9]{40}$/,ETAG=/^"[^"\x00-\x20\x7f]{1,250}"$/;
const SOURCES=['autopapa_georgia_open','myauto_georgia_list'],CBR='https://www.cbr.ru/scripts/XML_daily.asp';
const BASELINE='catalog/internal/manifest.json',MARKETS='markets/markets.json',EDITORIAL='catalog-editorial/current.json';
const PREVIEWS='offer-calculation-previews/current.json',MANAGEMENT='knowledge/management-vehicle-parameters/v1/current.json';
const IDENTITY='catalog/vehicle-encyclopedia-v2/',CORE='catalog/knowledge-core/';
const REFERENCES=['catalog/power-reference/30-minute-power','catalog/power-knowledge/vehicles'];
const LEGACY_COLLECTIONS=['models','variants','v2-bridge-variants'].map(name=>'catalog/vehicle-knowledge/'+name);
const FIXED=new Map([[BASELINE,64*MiB],[MARKETS,2*MiB],[EDITORIAL,8*MiB],[PREVIEWS,64*MiB],[MANAGEMENT,16*MiB]]);
const BUNDLED_FIXED=new Map([[IDENTITY+'manifest.json',8*MiB],[CORE+'manifest.json',8*MiB]]);
const execute=promisify(execFile);
const need=(value,code)=>{if(!value)throw Error('georgia_runtime_context_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value));
const digest=value=>hash(json(value));
const order=value=>Array.isArray(value)?value.map(order):object(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,order(value[key])])):value;
const gitBlobHash=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const filesystemKnowledge=key=>/^catalog\/vehicle-knowledge\/[A-Za-z0-9_.-]+\.json$/.test(key)||BUNDLED_FIXED.has(key)
 ||/^catalog\/(?:vehicle-encyclopedia-v2\/chunks\/(?:brands|models|variants)|knowledge-core\/chunks\/(?:models|variants))-\d{4,}\.json$/.test(key);
const runtimeChunk=key=>/^catalog\/(?:vehicle-encyclopedia-v2\/chunks\/(?:brands|models|variants)|knowledge-core\/chunks\/(?:models|variants))-\d+\.json$/.test(key);
const bundledKnowledge=key=>filesystemKnowledge(key)||REFERENCES.some(base=>key===base+'.json');
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const positive=value=>Number.isSafeInteger(value)&&value>0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const exactDate=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))
 &&new Date(value).toISOString().slice(0,10)===value;
const sameMeta=(a,b)=>a===null&&b===null||a&&b&&a.etag===b.etag&&a.bytes===b.bytes&&a.encoding===b.encoding;
const georgiaId=value=>typeof value==='string'&&/^[a-f0-9]{24}$/.test(value);
const sourceBound=(row,id=row?.id)=>object(row)&&row.market==='georgia'&&SOURCES.includes(row.sourceId)
 &&typeof row.sourceOfferId==='string'&&row.sourceOfferId.length>0&&georgiaId(id)&&hash(row.sourceId+':'+row.sourceOfferId).slice(0,24)===id;
function parse(bytes){try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_runtime_context_json');}}

/** Transport bounds apply to individual saved objects, never to inventory size. */
export function georgiaRuntimeObjectLimit(key) {
 if(FIXED.has(key))return FIXED.get(key);
 if(/^catalog\/internal\/offers\/(?:autopapa_georgia_open|myauto_georgia_list)\/[A-Za-z0-9_-]{1,180}\.json$/.test(key))return 64*MiB;
 if(/^catalog\/vehicle-knowledge\/[A-Za-z0-9_.-]+\.json$/.test(key))return 64*MiB;
 if(BUNDLED_FIXED.has(key))return BUNDLED_FIXED.get(key);
 if(/^knowledge\/encyclopedia\/calculation-releases\/[a-f0-9]{40}\.json$/.test(key))return MiB;
 if(/^knowledge\/encyclopedia\/calculation-indexes\/[a-f0-9]{64}\.json$/.test(key))return 256*MiB;
 if(/^catalog\/(?:vehicle-encyclopedia-v2\/chunks\/(?:brands|models|variants)|knowledge-core\/chunks\/(?:models|variants))-\d{4,}\.json$/.test(key))return 64*MiB;
 if(/^offer-calculations\/[a-f0-9]{64}\.json$/.test(key)
  ||/^offer-calculation-scenarios\/[a-f0-9]{64}\/[a-f0-9-]{36}\.json$/i.test(key))return 16*MiB;
 if(REFERENCES.some(base=>key===base+'.json'||key===base+'-index.json'
  ||new RegExp('^'+base+'-\\d{4}(?:-[a-f0-9-]{36})?\\.json$','i').test(key)))return 64*MiB;
 throw Error('georgia_runtime_context_read_scope');
}

/** Exact accepted Git data, independent of sparse checkout or mutable worktree
 * contents. No lazy fetch, fallback revision, seed invention or host-equivalence
 * claim. These are the files the accepted FS readers can actually consume. */
export async function createGeorgiaBundledReader({runtimeRoot,runtimeSha,runtimeTree}={}) {
 need(REV.test(runtimeSha??'')&&REV.test(runtimeTree??''),'bundled_runtime');await directory(runtimeRoot);
 const git=async(args,maxBuffer=2*MiB)=>{
  try{return (await execute('/usr/bin/git',args,{cwd:runtimeRoot,encoding:'buffer',maxBuffer,timeout:30000,
   env:{PATH:'/usr/local/bin:/usr/bin:/bin',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'}})).stdout;}
  catch{throw Error('georgia_runtime_context_bundled_git_unavailable');}
 };
 const verify=async()=>{
  const actual=(await git(['rev-parse','HEAD','HEAD^{tree}'])).toString().trim().split('\n');
  need(actual.length===2&&actual[0]===runtimeSha&&actual[1]===runtimeTree,'bundled_runtime_changed');
 };
 await verify();
 const raw=await git(['ls-tree','-rz','--full-tree',runtimeSha,'--','data/'+IDENTITY,'data/'+CORE,'data/catalog/vehicle-knowledge',
  ...REFERENCES.map(base=>'data/'+base+'.json')]);
 const entries=new Map();
 for(const line of raw.toString('utf8').split('\0').filter(Boolean)) {
  const match=/^(\d{6}) (blob|tree) ([a-f0-9]{40})\t(.+)$/.exec(line);need(match,'bundled_tree');
  const key=match[4].startsWith('data/')?match[4].slice(5):'';
  need(!runtimeChunk(key)||bundledKnowledge(key),'bundled_chunk_name');if(!bundledKnowledge(key))continue;
  need(match[1]==='100644'&&match[2]==='blob'&&!entries.has(key),'bundled_file');entries.set(key,match[3]);
 }
 need([...BUNDLED_FIXED.keys(),...REFERENCES.map(base=>base+'.json')].every(key=>entries.has(key)),'bundled_files_missing');
 const read=async({key,maxBytes})=>{
  need(bundledKnowledge(key)&&maxBytes===georgiaRuntimeObjectLimit(key)&&entries.has(key),'bundled_read_scope');
  const gitBlobSha1=entries.get(key),body=await git(['cat-file','blob',gitBlobSha1],maxBytes);
  need(body.length>0&&body.length<=maxBytes&&gitBlobHash(body)===gitBlobSha1,'bundled_blob');
  return {body,provenance:{source:'accepted-runtime-git',runtimeSha,runtimeTree,path:'data/'+key,gitBlobSha1,
   bytes:body.length,sha256:hash(body)}};
 };
 const inventory=async()=>{
  await verify();const files=[];
  for(const key of [...entries.keys()].sort()) {
   const {provenance}=await read({key,maxBytes:georgiaRuntimeObjectLimit(key)});
   files.push({path:provenance.path,gitBlobSha1:provenance.gitBlobSha1,bytes:provenance.bytes,sha256:provenance.sha256});
  }
  await verify();const receipt={version:1,kind:'georgia-bundled-knowledge-v1',runtimeSha,runtimeTree,files};
  return {receipt,receiptSha256:hash(json(order(receipt)))};
 };
 return Object.freeze({runtimeSha,runtimeTree,keys:Object.freeze([...entries.keys()].sort()),read,verify,inventory});
}
export async function inspectGeorgiaBundledKnowledge(options) {return (await createGeorgiaBundledReader(options)).inventory();}

/** Only configured REG HEAD/GET. No listing, mutation, redirects, supplier
 * endpoint, optional-empty-on-error conversion or credential-bearing errors. */
export function createGeorgiaRuntimeReader({environment=process.env,fetcher=globalThis.fetch}={}) {
 const expected={YC_OBJECT_STORAGE_ENDPOINT:'https://'+HOST,YC_OBJECT_STORAGE_BUCKET:BUCKET,
  YC_OBJECT_STORAGE_PREFIX:PREFIX,YC_OBJECT_STORAGE_REGION:'us-east-1'};
 for(const [key,value] of Object.entries(expected))need(environment?.[key]===value,'configuration');
 const accessKeyId=environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,secretAccessKey=environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 need(typeof accessKeyId==='string'&&/^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
  &&typeof secretAccessKey==='string'&&secretAccessKey.length>0&&secretAccessKey.length<=1024&&!/[\r\n\x00]/.test(secretAccessKey),'credentials');
 need(typeof fetcher==='function','transport');
 return async({method,key,maxBytes})=>{
  const cap=georgiaRuntimeObjectLimit(key);need(!filesystemKnowledge(key)&&['HEAD','GET'].includes(method)&&maxBytes===cap,'read_scope');
  try {
   const signed=signRawGcS3Request({method,host:HOST,path:'/'+BUCKET+'/'+PREFIX+key,
    region:'us-east-1',accessKeyId,secretAccessKey,at:Date.now()});
   const url='https://'+HOST+signed.canonicalPath;
   const response=await fetcher(url,{method,headers:signed.headers,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(60000)});
   need(!response.redirected&&(!response.url||response.url===url),'redirect');
   if(response.status===404){await response.body?.cancel();return null;}
   const encoding=response.headers.get('content-encoding')||'identity',length=response.headers.get('content-length');
   const meta={etag:response.headers.get('etag'),bytes:length&&/^\d+$/.test(length)?Number(length):NaN,encoding};
   need(response.status===200&&ETAG.test(meta.etag??'')&&positive(meta.bytes)&&meta.bytes<=cap&&['identity','gzip'].includes(encoding),'object_metadata');
   if(method==='HEAD'){await response.body?.cancel();return meta;}
   need(response.body,'body_missing');const chunks=[];let size=0;
   for await(const chunk of response.body){size+=chunk.byteLength;need(size<=cap,'object_size');chunks.push(Buffer.from(chunk));}
   let body=Buffer.concat(chunks,size);
   if(encoding==='identity')need(size===meta.bytes,'body_incomplete');
   else if(body[0]===0x1f&&body[1]===0x8b)body=gunzipSync(body,{maxOutputLength:cap});
   need(body.length>0&&body.length<=cap,'object_size');return {...meta,body};
  }catch{throw Error('georgia_runtime_context_transport_failed');}
 };
}
async function directory(value,create=false) {
 need(typeof value==='string'&&path.isAbsolute(value)&&path.normalize(value)===value,'directory');
 if(create){need(await fs.realpath(path.dirname(value))===path.dirname(value),'directory');await fs.mkdir(value,{mode:0o700});}
 const info=await fs.lstat(value);need(info.isDirectory()&&!info.isSymbolicLink()&&await fs.realpath(value)===value,'directory');
}
async function write(directory,name,bytes) {
 need(typeof name==='string'&&!name.startsWith('/')&&!name.split('/').some(part=>!part||part==='.'||part==='..')&&!name.includes('\\'),'local_path');
 const filename=path.join(directory,name);await fs.mkdir(path.dirname(filename),{recursive:true,mode:0o700});
 need(await fs.realpath(path.dirname(filename))===path.dirname(filename),'local_path');
 await fs.writeFile(filename,bytes,{flag:'wx',mode:0o600});
 const actual=await fs.readFile(filename);need(actual.equals(bytes),'local_readback');
 return {file:name,sha256:hash(bytes),bytes:bytes.length};
}
async function concurrent(items,fn) {
 let cursor=0,failure;const results=new Array(items.length);
 await Promise.all(Array.from({length:Math.min(4,items.length)},async()=>{for(;;){const i=cursor++;if(failure||i>=items.length)return;
  try{results[i]=await fn(items[i]);}catch(error){failure??=error;return;}}}));
 if(failure)throw failure;
 return results;
}
function selected(value,key,ids) {
 if(key===BASELINE){
  need(object(value)&&object(value.sources),'baseline_manifest');
  const selectedSources=Object.fromEntries(SOURCES.map(sourceId=>[sourceId,value.sources[sourceId]??null]));
  return {body:value,effective:selectedSources};
 }
 if(key===MARKETS) {
  need(Array.isArray(value),'market_shape');const matches=value.filter(row=>row?.id==='georgia');
  need(matches.length===1&&Array.isArray(matches[0].versions)&&matches[0].versions.every(object),'georgia_settings');
  return {body:[matches[0]],effective:[matches[0]]};
 }
 if(key===EDITORIAL) {
  need(object(value)&&typeof value.revision==='string'&&object(value.entries),'editorial_shape');const entries={};
  for(const [id,row] of Object.entries(value.entries))if(ids.has(id)) {
   need(row?.id===id&&sourceBound(row,id),'editorial_identity');entries[id]=row;
  }
  return {body:{revision:value.revision,entries},effective:entries};
 }
 if(key===PREVIEWS) {
  need(value?.version===1&&object(value.entries),'previews_shape');const entries={};
  for(const [id,row] of Object.entries(value.entries))if(ids.has(id)) {
   need(sourceBound(row,id),'preview_identity');entries[id]=row;
  }
  return {body:{version:1,entries},effective:entries};
 }
 return {body:value,effective:value};
}
function requiredCurrencies(editorial,records) {
 const wanted=new Set(['EUR','USD','RUB']);
 const add=currency=>{need(typeof currency==='string'&&/^[A-Z]{3}$/.test(currency),'required_currency');wanted.add(currency);};
 for(const entry of Object.values(editorial.entries))if(entry.sellerPrice!==undefined&&entry.sellerPrice!==null) {
  need(object(entry.sellerPrice)&&typeof entry.sellerPrice.amount==='number'&&Number.isFinite(entry.sellerPrice.amount)&&entry.sellerPrice.amount>0,'editorial_price');
  add(entry.sellerPrice.currency);
 }
 // Only actual captured manual inputs can add a currency. Historical result
 // currencies/totals are never a new rate authority or a normalization price.
 for(const record of records)for(const name of ['currency','sourceCurrency'])if(record?.draft?.[name])add(record.draft[name]);
 return [...wanted].sort();
}

/** Capture real, separately pinned saved inputs. The source IDs have already
 * been reconciled with openGeorgiaSavedSource. The accepted runtime/plan supplies
 * the encyclopedia pin; no key is selected by a listing or caller URL.
 * Baseline evidence is separate from the newly derived data/current snapshot.
 * finish repeats body hashes AND HEAD/GET metadata before the sealing receipt.
 * Shared roots may change only outside their selected Georgia projection.
 */
export async function beginGeorgiaRuntimeContext({outputDirectory,readObject,bundled,encyclopedia,sourceOfferIds,now=()=>new Date().toISOString()}={}) {
 need(typeof readObject==='function'&&typeof now==='function'&&REV.test(encyclopedia?.bindingReleaseSha??'')
  &&SHA.test(encyclopedia?.expectedIndexDigest??''),'arguments');
 need(bundled&&REV.test(bundled.runtimeSha??'')&&REV.test(bundled.runtimeTree??'')
  &&typeof bundled.read==='function'&&typeof bundled.verify==='function'&&typeof bundled.inventory==='function'&&Array.isArray(bundled.keys)
  &&bundled.keys.every(bundledKnowledge)&&new Set(bundled.keys).size===bundled.keys.length,'bundled_capability');
 const bundledKeys=[...bundled.keys].sort();
 need(Array.isArray(sourceOfferIds)&&sourceOfferIds.every(georgiaId)&&new Set(sourceOfferIds).size===sourceOfferIds.length,'source_ids');
 await directory(outputDirectory,true);const ids=new Set(sourceOfferIds),startedAt=now();need(iso(startedAt),'clock');
 await bundled.verify();const objects=new Map(),bundledObjects=new Map(),dataFiles=new Map();let finished=false;
 const bundledInventory=checkedGeorgiaBundledKnowledge(await bundled.inventory(),{runtimeSha:bundled.runtimeSha,runtimeTree:bundled.runtimeTree});
 need(digest(bundledInventory.receipt.files.map(row=>row.path.slice(5)))===digest(bundledKeys),'bundled_inventory_scope');
 const bundledPins=new Map(bundledInventory.receipt.files.map(row=>[row.path.slice(5),row]));
 const bundledInventoryPin=await write(outputDirectory,'GEORGIA_BUNDLED_KNOWLEDGE.json',json(bundledInventory));
 const observe=async key=>{
  const maxBytes=georgiaRuntimeObjectLimit(key);
  const one=async method=>{
   let row;try{row=await readObject({method,key,maxBytes});}catch{throw Error('georgia_runtime_context_read_failed');}
   if(row===null)return null;
   need(object(row)&&ETAG.test(row.etag??'')&&positive(row.bytes)&&row.bytes<=maxBytes
    &&['identity','gzip'].includes(row.encoding??'identity'),'object_metadata');
   const meta={etag:row.etag,bytes:row.bytes,encoding:row.encoding??'identity'};
   if(method==='HEAD')return meta;
   need(row.body instanceof Uint8Array&&row.body.length>0&&row.body.length<=maxBytes
    &&(meta.encoding==='gzip'||row.body.length===meta.bytes),'object_body');
   const body=Buffer.from(row.body);return {...meta,body,sha256:hash(body)};
  };
  const head=await one('HEAD'),body=await one('GET');need(sameMeta(head,body),'object_changed_during_read');return body;
 };
 const capture=async(key,{optional=false}={})=>{
  need(!objects.has(key),'duplicate_capture');const observed=await observe(key);need(observed!==null||optional,'required_object_missing');
  const pin=observed===null?null:await write(outputDirectory,'evidence/objects/'+hash(key)+'.bin',observed.body);
  const row=observed===null?{key,absent:true,value:null,pin:null}:{key,...observed,value:parse(observed.body),pin};objects.set(key,row);return row;
 };
 const observeBundled=async key=>{
  need(bundledKnowledge(key),'bundled_read_scope');const saved=await bundled.read({key,maxBytes:georgiaRuntimeObjectLimit(key)});
  const body=Buffer.from(saved?.body??[]),provenance=saved?.provenance;
  need(body.length>0&&body.length<=georgiaRuntimeObjectLimit(key)&&provenance?.source==='accepted-runtime-git'
   &&provenance.runtimeSha===bundled.runtimeSha&&provenance.runtimeTree===bundled.runtimeTree
   &&provenance.path==='data/'+key&&REV.test(provenance.gitBlobSha1??'')&&gitBlobHash(body)===provenance.gitBlobSha1
   &&provenance.bytes===body.length&&provenance.sha256===hash(body),'bundled_provenance');
  const expected=bundledPins.get(key);
  need(expected&&['path','gitBlobSha1','bytes','sha256'].every(name=>provenance[name]===expected[name]),'bundled_inventory_binding');
  return {body,provenance:{...provenance}};
 };
 const captureBundled=async(key,use='filesystem')=>{
  need(!bundledObjects.has(key),'duplicate_bundled_capture');
  const saved=await observeBundled(key),pin=await write(outputDirectory,'evidence/bundled/'+hash(key)+'.bin',saved.body);
  const row={key,...saved,pin,use,value:parse(saved.body)};bundledObjects.set(key,row);return row;
 };
 const data=async(key,bytes)=>{need(!dataFiles.has(key),'duplicate_data');const pin=await write(outputDirectory,'data/'+key,bytes);dataFiles.set(key,pin);};
 await concurrent([...FIXED.keys()],key=>capture(key,{optional:key===BASELINE}));
 const baselineManifest=objects.get(BASELINE),baselineItems=[],baselineIds=new Set(),baselineSources=[];
 if(!baselineManifest.absent){
  need(object(baselineManifest.value)&&object(baselineManifest.value.sources)&&iso(baselineManifest.value.updatedAt),'baseline_manifest');
  for(const sourceId of SOURCES){
   const entry=baselineManifest.value.sources[sourceId];if(entry===undefined){baselineSources.push({sourceId,status:'absent'});continue;}
   need(object(entry)&&natural(entry.count)&&Array.isArray(entry.chunks)&&new Set(entry.chunks).size===entry.chunks.length&&iso(entry.updatedAt),'baseline_source');
   let count=0;
   for(const key of entry.chunks){
    need(typeof key==='string'&&key.startsWith('catalog/internal/offers/'+sourceId+'/'),'baseline_chunk_scope');
    georgiaRuntimeObjectLimit(key);const chunk=await capture(key);need(Array.isArray(chunk.value),'baseline_chunk');
    for(const row of chunk.value){need(sourceBound(row)&&row.sourceId===sourceId&&row.offerType==='fixed'&&!baselineIds.has(row.id),'baseline_identity');
     baselineIds.add(row.id);baselineItems.push(row);count++;}
   }
   need(count===entry.count,'baseline_count');baselineSources.push({sourceId,status:'captured',count,chunks:[...entry.chunks],updatedAt:entry.updatedAt});
  }
 }
 const baselineBody=baselineManifest.absent||!baselineSources.some(row=>row.status==='captured')?null:
  json({version:1,updatedAt:baselineManifest.value.updatedAt,sourceCount:baselineItems.length,items:baselineItems});
 const baselinePin=baselineBody===null?null:await write(outputDirectory,'evidence/baseline/current.json',baselineBody);
 const management=objects.get(MANAGEMENT).value;
 need(management?.version===1&&typeof management.revision==='string'&&object(management.models),'management_shape');
 const bindingKey='knowledge/encyclopedia/calculation-releases/'+encyclopedia.bindingReleaseSha+'.json';
 const indexKey='knowledge/encyclopedia/calculation-indexes/'+encyclopedia.expectedIndexDigest+'.json';
 const binding=await capture(bindingKey);
 need(binding.value?.version===1&&binding.value.release===encyclopedia.bindingReleaseSha&&binding.value.digest===encyclopedia.expectedIndexDigest
  &&binding.value.key===indexKey,'encyclopedia_binding');
 const index=await capture(indexKey);
 need(index.value?.version===1&&object(index.value.models)&&index.value.digest===encyclopedia.expectedIndexDigest
  &&digest(index.value.models)===encyclopedia.expectedIndexDigest,'encyclopedia_index');
 await data('knowledge/encyclopedia/calculation-v1.json',index.body);
 for(const key of [MARKETS,EDITORIAL,PREVIEWS,MANAGEMENT])await data(key,json(selected(objects.get(key).value,key,ids).body));
 const editorial=selected(objects.get(EDITORIAL).value,EDITORIAL,ids).body,previews=selected(objects.get(PREVIEWS).value,PREVIEWS,ids).body;
 const identityManifest=await captureBundled(IDENTITY+'manifest.json'),manifest=identityManifest.value;
 need(manifest?.schemaVersion===2&&manifest.workspace==='vehicle-encyclopedia-v2'&&object(manifest.collections),'identity_manifest');
 await data(IDENTITY+'manifest.json',identityManifest.body);
 for(const [entity,plural] of [['brand','brands'],['model','models'],['variant','variants']]) {
  const group=manifest.collections[entity];need(object(group)&&positive(group.chunks)&&natural(group.records),'identity_chunks');
  const keys=Array.from({length:group.chunks},(_,i)=>IDENTITY+'chunks/'+plural+'-'+String(i+1).padStart(4,'0')+'.json');
  const rows=await concurrent(keys,key=>captureBundled(key));let count=0;
  for(const row of rows){need(row.value?.schemaVersion===2&&row.value.entityType===entity&&Array.isArray(row.value.records),'identity_chunk');count+=row.value.records.length;await data(row.key,row.body);}
  need(count===group.records,'identity_count');
 }
 const coreManifest=await captureBundled(CORE+'manifest.json'),core=coreManifest.value;
 need(core?.schemaVersion===1&&core.status==='ready'&&object(core.runtimeContract)&&core.runtimeContract.power30Min!==undefined&&object(core.files),'core_manifest');
 await data(CORE+'manifest.json',coreManifest.body);
 for(const [plural,entity,countKey] of [['models','compiled_model','compiledCanonicalModels'],['variants','compiled_variant','compiledSourceVariants']]) {
  const names=core.files[plural];need(Array.isArray(names)&&names.length>0&&new Set(names).size===names.length
   &&names.every(name=>typeof name==='string'&&new RegExp('^chunks/'+plural+'-\\d{4,}\\.json$').test(name))&&natural(core.counts?.[countKey]),'core_chunks');
  const rows=await concurrent(names.map(name=>CORE+name),key=>captureBundled(key));let count=0;
  for(const row of rows){need(row.value?.schemaVersion===1&&row.value.entityType===entity&&Array.isArray(row.value.records),'core_chunk');count+=row.value.records.length;await data(row.key,row.body);}
  need(count===core.counts[countKey],'core_count');
 }
 for(const key of bundledKeys.filter(key=>key.startsWith('catalog/vehicle-knowledge/'))){
  const row=await captureBundled(key);await data(key,row.body);
 }
 need(digest([...bundledObjects.keys()].sort())===digest(bundledKeys.filter(filesystemKnowledge)),'bundled_files_incomplete');
 for(const base of REFERENCES)await captureBundled(base+'.json','not-used-reg-precedence');
 for(const base of REFERENCES) {
  const index=await capture(base+'-index.json',{optional:true});
  if(index.absent){
   const stored=await capture(base+'.json',{optional:true});
   const row=stored.absent?bundledObjects.get(base+'.json'):stored;
   if(stored.absent)row.use='seed-after-confirmed-object-absence';
   need(Array.isArray(row.value),'reference_base');await data(row.key,row.body);continue;
  }
  const value=index.value;need(value?.version===1&&value.collection===path.posix.basename(base)&&positive(value.maxRecordsPerChunk)
   &&natural(value.total)&&Array.isArray(value.chunks),'reference_index');
  const seen=new Set();let count=0;
  for(const chunk of value.chunks) {
   need(object(chunk)&&typeof chunk.file==='string'&&path.posix.basename(chunk.file)===chunk.file&&!chunk.file.includes('\\')
    &&natural(chunk.count)&&!seen.has(chunk.file),'reference_chunk');
   const key=path.posix.dirname(base)+'/'+chunk.file;need(key===base+'.json'||key.startsWith(base+'-')&&!key.endsWith('-index.json'),'reference_scope');
   georgiaRuntimeObjectLimit(key);seen.add(chunk.file);const row=await capture(key);
   need(Array.isArray(row.value)&&row.value.length===chunk.count,'reference_count');count+=row.value.length;await data(key,row.body);
  }
  need(count===value.total,'reference_total');await data(index.key,index.body);
 }
 const savedRecords=[];
 for(const dependency of georgiaPricingLinkedInputs({offerIds:sourceOfferIds,savedPreviewIndex:previews,managementKnowledge:management})) {
  const row=await capture(dependency.file);need(object(row.value)&&row.value.offerId===dependency.offerId&&object(row.value.draft)
   &&/^[a-f0-9-]{36}$/i.test(row.value.version??'')
   &&row.value.identity===digest([dependency.offerId,'georgia',previews.entries[dependency.offerId].sourceId,previews.entries[dependency.offerId].sourceOfferId]),'saved_record');
  savedRecords.push(row.value);await data(row.key,row.body);
 }
 return {directory:outputDirectory,baseline:baselineBody===null?null:{bytes:Buffer.from(baselineBody),expectedSha256:hash(baselineBody)},baselinePin,baselineSources,
  georgiaBundledKnowledgeReceiptSha256:bundledInventory.receiptSha256,
  requiredCurrencies:requiredCurrencies(editorial,savedRecords),
  discoveryFiles:[...dataFiles.values()].map(row=>({...row})),
  discoveryAbsentPaths:[...REFERENCES,...LEGACY_COLLECTIONS].flatMap(base=>dataFiles.has(base+'-index.json')
   ?dataFiles.has(base+'.json')?[]:[base+'.json']:[base+'-index.json']).sort(),
  async finish({verifiedNormalizedSnapshot,modelYears,fxBatch,semanticModels,sourceDescriptor}) {
   need(!finished,'already_finished');finished=true;
   need(verifiedNormalizedSnapshot?.version===1&&iso(verifiedNormalizedSnapshot.updatedAt)
    &&verifiedNormalizedSnapshot.sourceCount===ids.size&&Array.isArray(verifiedNormalizedSnapshot.items)
    &&verifiedNormalizedSnapshot.items.length===ids.size&&new Set(verifiedNormalizedSnapshot.items.map(row=>row.id)).size===ids.size
    &&verifiedNormalizedSnapshot.items.every(row=>ids.has(row.id)),'normalized_snapshot');
   const linked=georgiaPricingLinkedInputs({offerIds:sourceOfferIds,savedPreviewIndex:previews,managementKnowledge:management,modelYears});
   for(const dependency of linked)if(!objects.has(dependency.file)) {
    const row=await capture(dependency.file,{optional:true});
    need(row.absent||row.value?.offerId===dependency.offerId&&row.value.version===dependency.version&&object(row.value.draft),'scenario_binding');
    await data(row.key,row.absent?json(null):row.body);
   }
   const observations=await concurrent([...objects.values()].sort((a,b)=>a.key.localeCompare(b.key)),async first=>{
    const after=await observe(first.key);let stable;
    if(first.absent)stable=after===null;
    else if(after===null)stable=false;
    else if([BASELINE,MARKETS,EDITORIAL,PREVIEWS].includes(first.key))stable=digest(selected(first.value,first.key,ids).effective)
      ===digest(selected(parse(after.body),first.key,ids).effective);
    else stable=sameMeta(first,after)&&first.sha256===after.sha256;
    need(stable,'inputs_changed');
    const rechecked=after===null?null:await write(outputDirectory,'evidence/rechecked/'+hash(first.key)+'.bin',after.body);
    return {key:first.key,first:first.absent?null:{etag:first.etag,bytes:first.bytes,encoding:first.encoding,sha256:first.sha256,file:first.pin.file},
     rechecked:after===null?null:{etag:after.etag,bytes:after.bytes,encoding:after.encoding,sha256:after.sha256,file:rechecked.file},
     effectiveSha256:first.absent?null:digest(selected(first.value,first.key,ids).effective),sharedObjectChanged:!first.absent&&first.sha256!==after?.sha256};
   });
   await bundled.verify();
   need(hash(await fs.readFile(path.join(outputDirectory,bundledInventoryPin.file)))===bundledInventoryPin.sha256,'local_input_changed');
   need(digest([...bundled.keys].sort())===digest(bundledKeys),'bundled_files_changed');
   const bundledObservations=await concurrent([...bundledObjects.values()].sort((a,b)=>a.key.localeCompare(b.key)),async first=>{
    const after=await observeBundled(first.key);
    need(digest(after.provenance)===digest(first.provenance)&&after.body.equals(first.body),'inputs_changed');
    return {key:first.key,use:first.use,...first.provenance,evidenceFile:first.pin.file,recheckedSha256:hash(after.body)};
   });
   await bundled.verify();
   await data('catalog/georgia/current.json',json(verifiedNormalizedSnapshot));
   await data('catalog/georgia/semantic-models.json',json(semanticModels));
   await data('catalog/georgia/source-descriptor.json',json(sourceDescriptor));await data('fees/exchange-rates.json',json(georgiaPricingStoredRates(fxBatch)));
   for(const pin of dataFiles.values()) {
    const filename=path.join(outputDirectory,pin.file),info=await fs.lstat(filename);
    need(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1&&hash(await fs.readFile(filename))===pin.sha256,'local_input_changed');
   }
   const completedAt=now();need(iso(completedAt)&&completedAt>=startedAt,'clock');
   const receipt={version:1,kind:'georgia-runtime-inputs-v1',market:'georgia',startedAt,completedAt,
    encyclopedia:{...encyclopedia,bindingSha256:binding.sha256,indexSha256:index.sha256},baseline:baselinePin,baselineSources,
    sourceSnapshotSha256:digest(verifiedNormalizedSnapshot),fxReceiptSha256:fxBatch.receiptSha256,objects:observations,
    georgiaBundledKnowledgeReceiptSha256:bundledInventory.receiptSha256,georgiaBundledKnowledgeInventory:bundledInventoryPin,
    bundledObjects:bundledObservations,bundledAuthority:'accepted-runtime-git',hostFilesystemEqualityClaim:false,
    dataFiles:[...dataFiles.values()].sort((a,b)=>a.file.localeCompare(b.file)),effectiveInputsRechecked:true,globalAtomicSnapshot:false,
    storageWrites:0,supplierRequests:0,publicationAuthority:false};
   const pin=await write(outputDirectory,'GEORGIA_RUNTIME_INPUTS.json',json(receipt));return {receipt,receiptSha256:pin.sha256,paths:{directory:outputDirectory,receipt:path.join(outputDirectory,pin.file)}};
  }};
}

/** One ordinary official XML request, kept privately before decoding. No
 * fallback date, stored-rate fallback, source refresh, provider retry or remote
 * write. Required extra currencies come from the captured Georgia manual inputs.
 */
export async function captureGeorgiaPricingFx({directory:outputDirectory,sourceObservedAt,requiredCurrencies:currencies,request=globalThis.fetch,now=()=>new Date().toISOString()}={}) {
 await directory(outputDirectory);need(iso(sourceObservedAt)&&Array.isArray(currencies)&&currencies.every(code=>typeof code==='string'&&/^[A-Z]{3}$/.test(code))
  &&new Set(currencies).size===currencies.length&&['EUR','USD','RUB'].every(code=>currencies.includes(code))
  &&typeof request==='function'&&typeof now==='function','fx_arguments');
 const pricingAsOf=now();need(iso(pricingAsOf)&&pricingAsOf>=sourceObservedAt,'fx_clock');const runId=randomUUID();
 await write(outputDirectory,'evidence/fx/invocation.json',json({version:1,market:'georgia',runId,sourceObservedAt,pricingAsOf,url:CBR,method:'GET'}));
 let response,bytes;
 try {response=await request(CBR,{method:'GET',cache:'no-store',headers:{accept:'application/xml,text/xml,*/*','user-agent':'AvtoCenaCatalog/1.0'},
  redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)});
  need(response&&typeof response.arrayBuffer==='function','fx_response');bytes=Buffer.from(await response.arrayBuffer());}
 catch{throw Error('georgia_runtime_context_fx_request_failed');}
 const observedAt=now();need(iso(observedAt)&&observedAt>=pricingAsOf,'fx_clock');
 const raw=await write(outputDirectory,'evidence/fx/cbr.xml.bin',bytes);
 const responsePin=await write(outputDirectory,'evidence/fx/response.json',json({version:1,runId,requestedAt:pricingAsOf,receivedAt:observedAt,
  status:response.status,url:CBR,redirected:response.redirected===true,contentType:response.headers?.get?.('content-type')??null,raw}));
 need(response.status===200&&!response.redirected&&(!response.url||response.url===CBR),'fx_http');
 const prefix=bytes.subarray(0,200).toString('ascii'),declared=prefix.match(/encoding\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase()??'utf-8';
 need(['utf-8','utf8','windows-1251'].includes(declared),'fx_encoding');
 let xml;try{xml=new TextDecoder(declared,{fatal:true}).decode(bytes);}catch{throw Error('georgia_runtime_context_fx_encoding');}
 need(!/<!DOCTYPE|<!ENTITY/i.test(xml),'fx_xml');
 const dates=[...xml.matchAll(/<ValCurs\b[^>]*\bDate=["'](\d\d)\.(\d\d)\.(\d{4})["']/gi)];
 need(dates.length===1&&/<\/ValCurs>\s*$/.test(xml),'fx_date');const date=dates[0][3]+'-'+dates[0][2]+'-'+dates[0][1];
 need(exactDate(date)&&Math.abs(Date.parse(pricingAsOf)-Date.parse(date))<=4*86400000,'fx_stale_date');
 const available=new Map();
 const tag=(block,name)=>{const values=[...block.matchAll(new RegExp('<'+name+'>([^<]*)</'+name+'>','gi'))];need(values.length===1,'fx_xml');return values[0][1].trim();};
 for(const match of xml.matchAll(/<Valute\b[^>]*>([\s\S]*?)<\/Valute>/gi)) {
  const currency=tag(match[1],'CharCode'),nominalText=tag(match[1],'Nominal').replace(/\s/g,''),valueText=tag(match[1],'Value').replace(/\s/g,'');
  need(/^[A-Z]{3}$/.test(currency)&&!available.has(currency)&&currency!=='RUB'&&/^\d+$/.test(nominalText)&&/^\d+(?:,\d+)?$/.test(valueText),'fx_quote');
  const nominal=Number(nominalText),cbrRate=Number(valueText.replace(',','.')),effectiveRate=cbrRate/nominal;
  need(positive(nominal)&&Number.isFinite(cbrRate)&&cbrRate>0&&Number.isFinite(effectiveRate)&&effectiveRate>0,'fx_quote');
  available.set(currency,{currency,cbrRate,nominal,effectiveRate,rateDate:date,rateSource:'cbr_live',fetchedAt:observedAt});
 }
 const rates={};
 for(const currency of [...currencies].sort()) {
  if(currency==='RUB')rates.RUB={currency:'RUB',cbrRate:1,nominal:1,effectiveRate:1,rateDate:pricingAsOf.slice(0,10),rateSource:'cbr',fetchedAt:observedAt};
  else {need(available.has(currency),'fx_currency_missing');rates[currency]=available.get(currency);}
 }
 const receipt={version:1,market:'georgia',runId,pricingAsOf,observedAt,rates};const receiptSha256=hash(json(receipt));
 const evidence={version:1,kind:'georgia-official-cbr-fx-v1',url:CBR,method:'GET',requestCount:1,sourceObservedAt,
  raw,responseSha256:responsePin.sha256,quoteDate:date,rubBasis:'identity-at-pricing-date',receipt,receiptSha256,storedFallbackUsed:false};
 await write(outputDirectory,'evidence/fx/receipt.json',json(evidence));
 return {receipt,receiptSha256,evidence};
}
