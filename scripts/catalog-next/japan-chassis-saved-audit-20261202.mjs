// Bounded saved-state investigation. Built-ins only; no application or supplier client.
// S3: GET fixed objects, GET bucket versioning, one exact-key versions page per diagnostic.
import {createHash,createHmac} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const BASE_SHA='dda7f82611200c09dd09d87cb9485e2b99ba00dc';
export const REFERENCE_RUNTIME_SHA='cf1a2c03a1b36a46e7784aed801223fd161279fb';
export const ADDED_PATHS=Object.freeze([
 '.github/workflows/japan-chassis-saved-audit-20261202.yml',
 'scripts/catalog-next/japan-chassis-saved-audit-20261202.mjs',
 'tests/catalog-next-japan-chassis-saved-audit.test.mjs',
]);
export const LIMIT=Object.freeze({requests:25,concurrency:4,totalMs:45000,requestMs:5000,
 diagnosticBytes:65536,cacheBytes:262144,totalBytes:5242880,versionKeys:64,versionReads:4,outputBytes:65536});
export const WINDOW=Object.freeze({from:'2026-12-02T11:15:00.000Z',to:'2026-12-02T11:25:59.999Z'});
const ENDPOINT='https://s3.regru.cloud',BUCKET='avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',REGION='us-east-1';
export const OBJECTS=Object.freeze([
 {slot:'last-chassis-failure',type:'failure',key:PREFIX+'integrations/ajes/catalog-failure-pages/stats-chassis.json'},
 {slot:'last-chassis-aggregate',type:'aggregate',key:PREFIX+'catalog/partner-cache/ajes/evidence/chassis-last.json'},
 ...Array.from({length:16},(_,slot)=>({slot:'chassis-cache-'+slot,type:'cache',key:PREFIX+'catalog/partner-cache/ajes/queries/directories/chassis-'+slot+'.json'})),
].map(Object.freeze));
const DIAGNOSTICS=OBJECTS.slice(0,2),ROOT=fileURLToPath(new URL('../../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
const encode=value=>encodeURIComponent(value).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const int=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
class AuditError extends Error{constructor(code,status=null){super(code);this.code=code;this.status=status;}}
const need=(value,code)=>{if(!value)throw new AuditError(code);};
function time(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))return null;
 const stamp=Date.parse(value);return Number.isFinite(stamp)&&new Date(stamp).toISOString()===value.replace(/(?<!\.\d{3})Z$/,'.000Z')?stamp:null;
}
const inWindow=value=>time(value)!==null&&time(value)>=Date.parse(WINDOW.from)&&time(value)<=Date.parse(WINDOW.to);
const iso=value=>time(value)===null?null:new Date(time(value)).toISOString();
const reason=value=>typeof value==='string'&&/^(?:http_[1-5]\d\d|client_ip_missing|visitor_restricted|not_configured|request_failed|request_timeout|connect_timeout|quota_exhausted|quota_busy|quota_invalid|local_busy|invalid_response|empty_response|query_too_large|response_too_large|identity_mismatch|directory_unavailable|directory_too_large|directory_page_repeated|market_not_supported|operation_failed)$/.test(value)?value:null;
const ownKeys=(value,allowed,required=[])=>plain(value)&&Object.keys(value).every(key=>allowed.includes(key))&&required.every(key=>Object.hasOwn(value,key));

export function verifyInvocation({env=process.env,root=ROOT,git=(args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:65536,timeout:5000}).trim()}={}){
 const workflow='jeep-jim/AvtoCena/'+ADDED_PATHS[0]+'@refs/heads/main';
 need(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'&&env.GITHUB_REPOSITORY_ID==='1289722938'
  &&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'
  &&env.GITHUB_JOB==='inspect'&&env.GITHUB_WORKFLOW_REF===workflow&&/^[1-9]\d{0,19}$/.test(env.GITHUB_RUN_ID??'')
  &&/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??''),'invocation_rejected');
 need(git(['rev-parse','HEAD'])===env.GITHUB_SHA,'source_head_mismatch');
 need(git(['show','-s','--format=%P',env.GITHUB_SHA])===BASE_SHA,'source_parent_mismatch');
 need(git(['diff','--name-only','HEAD','--'])==='','source_worktree_mismatch');
 const delta=git(['diff-tree','--no-commit-id','--name-status','--no-renames','-r',BASE_SHA,env.GITHUB_SHA]);
 need(delta.split('\n').sort().join('\n')===ADDED_PATHS.map(name=>'A\t'+name).sort().join('\n'),'source_delta_mismatch');
 return {sourceSha:env.GITHUB_SHA,sourceParent:BASE_SHA,runId:env.GITHUB_RUN_ID,attempt:1};
}

// Enumerated facts only. Provider payload, SQL, visitor address and arbitrary fields never escape.
export function sanitizeValidation(value,record){
 const codes={decode:['gzip_invalid','json_invalid'],page_shape:['root_not_array','row_limit_exceeded','row_not_object'],
  aggregate_shape:['total_invalid','count_row_count','make_name_missing'],empty_confirmation:['count_unavailable','count_unverified'],http_status:['non_success_status']};
 if(!ownKeys(value,['version','phase','code','wireBytes','decodedBytes','rootKind','rowCount','originCode','httpBody'],['version','phase','code'])
  ||value.version!==1||!Object.hasOwn(codes,value.phase)||!codes[value.phase].includes(value.code))return null;
 const result={version:1,phase:value.phase,code:value.code};
 if(value.phase==='http_status'){
  const body=value.httpBody,flags=['gzip','sqlSyntax','unknownColumn','unsupportedQuery','accessRefusal','credentialError','shortBotOrBan'];
  if(!ownKeys(value,['version','phase','code','httpBody'],['httpBody'])
   ||!int(record.httpStatus,300,599)||record.outcome!==(record.httpStatus===414?'query_too_large':'http_'+record.httpStatus)
   ||!ownKeys(body,['inspectedBytes','truncated','stop',...flags],['inspectedBytes','truncated','stop',...flags])
   ||!int(body.inspectedBytes,0,4096)||typeof body.truncated!=='boolean'
   ||!['complete','byte_limit','read_limit','time_limit','deadline','read_error','no_body'].includes(body.stop)
   ||body.truncated!==!['complete','no_body'].includes(body.stop)||flags.some(key=>typeof body[key]!=='boolean')
   ||body.stop==='byte_limit'&&body.inspectedBytes!==4096||body.stop==='no_body'&&body.inspectedBytes!==0
   ||body.inspectedBytes===0&&flags.some(key=>body[key])
   ||body.gzip&&(body.inspectedBytes<2||flags.some(key=>key!=='gzip'&&body[key]))
   ||body.shortBotOrBan&&(body.stop!=='complete'||body.inspectedBytes>256||!body.accessRefusal))return null;
  return {...result,httpBody:Object.fromEntries(['inspectedBytes','truncated','stop',...flags].map(key=>[key,body[key]]))};
 }
 if(Object.hasOwn(value,'httpBody'))return null;
 for(const key of ['wireBytes','decodedBytes','rowCount'])if(Object.hasOwn(value,key)){
  if(!int(value[key],0,2097152))return null;result[key]=value[key];
 }
 if(Object.hasOwn(value,'rootKind')){
  if(!['array','object','string','number','boolean','null'].includes(value.rootKind))return null;result.rootKind=value.rootKind;
 }
 if(Object.hasOwn(value,'rowCount')&&value.rootKind!=='array')return null;
 if(value.phase==='empty_confirmation'){
  if(!reason(value.originCode))return null;result.originCode=reason(value.originCode);
 }else if(Object.hasOwn(value,'originCode'))return null;
 return result;
}
export function sanitizeFailure(value){
 need(plain(value)&&value.table==='stats'&&value.kind==='chassis','record_scope_mismatch');
 const sql=typeof value.sql==='string'&&Buffer.byteLength(value.sql)<=LIMIT.diagnosticBytes?value.sql:null;
 const result={table:'stats',kind:'chassis',startedAt:iso(value.startedAt),finishedAt:iso(value.finishedAt),
  inIncidentWindow:inWindow(value.startedAt)&&inWindow(value.finishedAt),
  page:int(value.page,1,1000000)?value.page:null,pageSize:int(value.pageSize,1,500)?value.pageSize:null,
  outcome:reason(value.outcome),httpStatus:int(value.httpStatus,100,599)?value.httpStatus:null,
  providerCategory:typeof value.providerCode==='string'&&/^(?:bot|ban)\d{0,13}$/.test(value.providerCode)?value.providerCode.replace(/\d/g,''):null,
  sqlSha256:sql===null?null:hash(sql),sqlBytes:sql===null?null:Buffer.byteLength(sql),
  selectionHints:sql===null?null:{chassisProjection:sql.startsWith('select kuzov, count(*) from stats where '),
   hondaLiteral:sql.includes("marka_name='HONDA'"),fitLiteral:sql.includes("model_name='FIT'"),fitFamilyLiteral:sql.includes("model_name like 'FIT %'")},
  responseValidation:sanitizeValidation(value.responseValidation,value)};
 return result;
}
export function sanitizeAggregate(value){
 need(plain(value)&&Array.isArray(value.fields)&&value.fields.length<=30&&plain(value.numeric),'aggregate_shape_invalid');
 const allowed=new Set(['kuzov','tag0','tag1','tag2','total','count','count(*)']);
 const fields=value.fields.filter(field=>typeof field==='string').map(field=>field.toLowerCase().replace(/\s/g,''));
 const known=[...new Set(fields.filter(field=>allowed.has(field)))].sort();
 const numeric={};let invalidNumericFields=0;
 for(const [key,entry] of Object.entries(value.numeric)){
  const normalized=key.toLowerCase().replace(/\s/g,'');
  if(allowed.has(normalized)&&/^\d+$/.test(String(entry))&&int(Number(entry),0,Number.MAX_SAFE_INTEGER))numeric[normalized]=Number(entry);
  else invalidNumericFields++;
 }
 return {observedAt:iso(value.observedAt),inIncidentWindow:inWindow(value.observedAt),array:typeof value.array==='boolean'?value.array:null,
  rowCount:int(value.length,0,2097152)?value.length:null,recognizedFields:known,
  unrecognizedFieldCount:value.fields.length-fields.filter(field=>allowed.has(field)).length,numeric,invalidNumericFields,
  queryBinding:'not_recorded',attribution:'first_row_shape_only'};
}
const codeValid=value=>typeof value==='string'&&value===value.trim()&&(value===''||/^[\p{L}\p{N} .+()&/-]{1,80}$/u.test(value));
export function sanitizeCache(saved){
 need(plain(saved)&&digest(saved.hash)&&plain(saved.value),'cache_shape_invalid');
 const value=saved.value,rows=Array.isArray(value.chassis)?value.chassis:null;
 need(rows&&rows.length<=500,'cache_shape_invalid');
 const seen=new Set();let invalidCodeGroups=0,invalidCountGroups=0,duplicateCodeGroups=0,unknownCodeGroups=0,positiveCodeGroups=0;
 let sourceCount=0,sourceCountSafe=true;
 for(const row of rows){
  if(!ownKeys(row,['code','total'],['code','total'])||!codeValid(row.code))invalidCodeGroups++;
  if(!int(row?.total,0,Number.MAX_SAFE_INTEGER)){invalidCountGroups++;sourceCountSafe=false;}
  else {sourceCount+=row.total;if(!Number.isSafeInteger(sourceCount))sourceCountSafe=false;}
  if(typeof row?.code==='string'){if(seen.has(row.code))duplicateCodeGroups++;seen.add(row.code);}
  if(row?.code==='')unknownCodeGroups++;
  if(codeValid(row?.code)&&row.code!==''&&int(row.total,1,Number.MAX_SAFE_INTEGER))positiveCodeGroups++;
 }
 const structurallyValid=int(value.page,1,10)&&value.pageSize===500&&int(value.received,0,500)&&value.received===rows.length
  &&Array.isArray(value.items)&&value.items.length===0&&value.rejected===0&&typeof value.stale==='boolean'
  &&(!Object.hasOwn(value,'partial')||typeof value.partial==='boolean')&&iso(value.observedAt)!==null
  &&invalidCodeGroups===0&&invalidCountGroups===0&&duplicateCodeGroups===0;
 return {querySha256:saved.hash,observedAt:iso(value.observedAt),page:int(value.page,1,10)?value.page:null,
  received:int(value.received,0,500)?value.received:null,stale:typeof value.stale==='boolean'?value.stale:null,
  partial:value.partial===true,structurallyValid,codeGroups:rows.length,positiveCodeGroups,unknownCodeGroups,
  invalidCodeGroups,invalidCountGroups,duplicateCodeGroups,uniqueLiteralCodeCount:seen.size,
  sourceCount:sourceCountSafe?sourceCount:null,containsGs6:seen.has('GS6'),
  selectionIdentity:'hash_only_model_not_stored',completeness:'individual_saved_page_not_full_inventory'};
}

// Small XML parser copied from the prior reviewed read-only history reader.
export function parseXml(text){
 need(Buffer.byteLength(text)<=LIMIT.diagnosticBytes,'xml_limit');
 text=text.replace(/^\uFEFF/,'').replace(/^<\?xml\s+version=['"]1\.0['"](?:\s+encoding=['"]UTF-8['"])?\s*\?>\s*/i,'');
 need(!/<[!?]/.test(text)&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text),'xml_invalid');
 const document={name:'',children:[],text:''},stack=[document],tokens=text.match(/<[^>]*>|[^<]+/g)??[];
 need(tokens.join('')===text&&tokens.length<=4096,'xml_invalid');let nodes=0;
 const decode=value=>{
  need(!/&(?!(?:amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/.test(value),'xml_invalid');
  return value.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,(_,entity)=>{
   if(!entity.startsWith('#'))return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[entity];
   const n=entity.startsWith('#x')?parseInt(entity.slice(2),16):Number(entity.slice(1));
   need(n===9||n===10||n===13||n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff),'xml_invalid');return String.fromCodePoint(n);
  });
 };
 for(const token of tokens){
  if(!token.startsWith('<')){stack.at(-1).text+=decode(token);continue;}
  const close=/^<\/([A-Za-z][A-Za-z0-9]*)\s*>$/.exec(token);
  if(close){need(stack.length>1&&stack.at(-1).name===close[1]&&(!stack.at(-1).children.length||!stack.at(-1).text.trim()),'xml_invalid');stack.pop();continue;}
  const open=/^<([A-Za-z][A-Za-z0-9]*)(\s+xmlns=(?:"[^"<>&]*"|'[^'<>&]*'))?\s*(\/?)>$/.exec(token);
  need(open&&(!open[2]||stack.length===1)&&++nodes<=1600&&stack.length<=5,'xml_invalid');
  const node={name:open[1],children:[],text:''};stack.at(-1).children.push(node);if(!open[3])stack.push(node);
 }
 need(stack.length===1&&document.children.length===1&&!document.text.trim()&&!document.children[0].text.trim(),'xml_invalid');return document.children[0];
}
function field(node,name,optional=false){
 const matches=node.children.filter(child=>child.name===name);need(matches.length===1||optional&&matches.length===0,'xml_invalid');
 if(!matches.length)return null;need(!matches[0].children.length&&!node.text.trim(),'xml_invalid');return matches[0].text;
}
export function parseVersions(text,key){
 need(DIAGNOSTICS.some(row=>row.key===key),'request_scope');
 const root=parseXml(text);need(root.name==='ListVersionsResult','xml_invalid');
 const decode=value=>{try{return decodeURIComponent(value);}catch{throw new AuditError('xml_invalid');}};
 need(field(root,'Name')===BUCKET&&field(root,'EncodingType')==='url'&&decode(field(root,'Prefix'))===key
  &&field(root,'MaxKeys')===String(LIMIT.versionKeys)&&!root.children.some(row=>row.name==='CommonPrefixes'),'listing_scope');
 const truncated=field(root,'IsTruncated');need(['true','false'].includes(truncated),'xml_invalid');
 const entries=root.children.filter(row=>['Version','DeleteMarker'].includes(row.name));need(entries.length<=LIMIT.versionKeys,'listing_limit');
 const selected=[],seen=new Set();let skippedWindowVersions=0;
 for(const entry of entries){
  need(decode(field(entry,'Key'))===key,'listing_scope');
  const versionId=field(entry,'VersionId'),lastModified=field(entry,'LastModified');
  need(/^[\x21-\x7e]{1,1024}$/.test(versionId)&&time(lastModified)!==null&&!seen.has(versionId),'xml_invalid');seen.add(versionId);
  if(entry.name==='DeleteMarker')continue;
  const sizeText=field(entry,'Size');need(/^\d{1,10}$/.test(sizeText),'xml_invalid');const size=Number(sizeText);
  if(inWindow(lastModified)){
   if(size>0&&size<=LIMIT.diagnosticBytes)selected.push({key,versionId,lastModified,size});else skippedWindowVersions++;
  }
 }
 return {entries:entries.length,truncated:truncated==='true',skippedWindowVersions,selected:selected.sort((a,b)=>time(b.lastModified)-time(a.lastModified))};
}
export function requestUrl(descriptor){
 need(plain(descriptor),'request_scope');
 let key=null,params={};
 if(descriptor.operation==='current'){
  need(ownKeys(descriptor,['operation','key'],['key'])&&OBJECTS.some(row=>row.key===descriptor.key),'request_scope');key=descriptor.key;
 }else if(descriptor.operation==='versioning')need(ownKeys(descriptor,['operation']),'request_scope'),params={versioning:''};
 else if(descriptor.operation==='versions'){
  need(ownKeys(descriptor,['operation','key'],['key'])&&DIAGNOSTICS.some(row=>row.key===descriptor.key),'request_scope');
  params={versions:'',prefix:descriptor.key,'max-keys':String(LIMIT.versionKeys),'encoding-type':'url'};
 }else if(descriptor.operation==='version'){
  need(ownKeys(descriptor,['operation','key','versionId'],['key','versionId'])&&DIAGNOSTICS.some(row=>row.key===descriptor.key)
   &&typeof descriptor.versionId==='string'&&/^[\x21-\x7e]{1,1024}$/.test(descriptor.versionId),'request_scope');key=descriptor.key;params={versionId:descriptor.versionId};
 }else throw new AuditError('request_scope');
 const query=Object.entries(params).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,value])=>encode(key)+'='+encode(value)).join('&');
 const url=new URL(ENDPOINT+'/'+BUCKET+(key===null?'':'/'+key.split('/').map(encode).join('/')));url.search=query;
 need(url.origin===ENDPOINT&&!url.username&&!url.password&&!url.hash&&url.pathname==='/'+BUCKET+(key===null?'':'/'+key),'request_scope');
 return url;
}
function abortable(promise,signal){
 return new Promise((resolve,reject)=>{
  const stop=()=>reject(new AuditError('deadline'));if(signal.aborted)return stop();
  signal.addEventListener('abort',stop,{once:true});
  Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
 });
}
const json=body=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));
const xml=body=>new TextDecoder('utf-8',{fatal:true}).decode(body);
const safeError=error=>({readStatus:error instanceof AuditError?error.code:'record_invalid',httpStatus:error instanceof AuditError?error.status:null});

export async function diagnose({env=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 const report={version:1,kind:'japan-chassis-saved-audit-20261202-v1',status:'diagnostic_failed',
  referenceRuntimeSha:REFERENCE_RUNTIME_SHA,startedAt:new Date(now()).toISOString(),finishedAt:null,window:WINDOW,limits:LIMIT,
  attribution:'saved_time_and_sql_only_not_visitor',requests:0,acceptedResponseBytes:0,peakConcurrency:0,
  supplierRequests:0,writes:0,vehicleCacheReads:0,detailReads:0,current:[],
  history:{versioning:'unverified',readStatus:'not_started',listings:[],versionReads:0,records:[],boundedHistoryComplete:false},
  coverage:{scope:'16_fixed_successful_chassis_cache_slots',fullModelCoverageEstablished:false,inventoryCoverage:'not_measured'},readErrors:[]};
 const deadline=now()+LIMIT.totalMs,globalController=new AbortController(),globalTimer=setTimeout(()=>globalController.abort(),LIMIT.totalMs);
 let active=0;
 async function get(descriptor,maxBytes,version=null){
  need(now()<deadline&&!globalController.signal.aborted,'deadline');need(report.requests<LIMIT.requests,'request_limit');need(active<LIMIT.concurrency,'concurrency_limit');
  const url=requestUrl(descriptor),query=url.search.slice(1),stamp=new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g,''),day=stamp.slice(0,8),payload=hash('');
  const scope=day+'/'+REGION+'/s3/aws4_request',headers={host:url.host,'x-amz-content-sha256':payload,'x-amz-date':stamp};
  const names=Object.keys(headers).sort(),canonical=names.map(name=>name+':'+headers[name]+'\n').join('');
  const signing=hmac(hmac(hmac(hmac('AWS4'+env.REGCLOUD_S3_SECRET_ACCESS_KEY,day),REGION),'s3'),'aws4_request');
  const signature=createHmac('sha256',signing).update(['AWS4-HMAC-SHA256',stamp,scope,hash(['GET',url.pathname,query,canonical,names.join(';'),payload].join('\n'))].join('\n')).digest('hex');
  headers.authorization='AWS4-HMAC-SHA256 Credential='+env.REGCLOUD_S3_ACCESS_KEY_ID+'/'+scope+', SignedHeaders='+names.join(';')+', Signature='+signature;headers['accept-encoding']='identity';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.min(LIMIT.requestMs,deadline-now())),signal=AbortSignal.any([controller.signal,globalController.signal]);
  let response,reader;report.requests++;active++;report.peakConcurrency=Math.max(report.peakConcurrency,active);
  try{
   response=await abortable(fetcher(url,{method:'GET',headers,redirect:'error',signal}),signal);
   need(response.status===200,response.status===404?'missing':'storage_http_failed');
   need(!response.redirected&&(!response.url||response.url===url.href),'response_destination');
   need(!response.headers.get('content-encoding')||response.headers.get('content-encoding')==='identity','response_encoding');
   if(version)need(response.headers.get('x-amz-version-id')===version.versionId,'version_binding');
   const declared=response.headers.get('content-length');
   need(declared===null||/^\d{1,10}$/.test(declared)&&Number(declared)<=maxBytes&&Number(declared)+report.acceptedResponseBytes<=LIMIT.totalBytes,'byte_limit');
   reader=response.body?.getReader();need(reader,'response_empty');const chunks=[];let bytes=0;
   while(true){
    const item=await abortable(reader.read(),signal);if(item.done)break;
    need(item.value instanceof Uint8Array&&bytes+item.value.byteLength<=maxBytes&&report.acceptedResponseBytes+item.value.byteLength<=LIMIT.totalBytes,'byte_limit');
    bytes+=item.value.byteLength;report.acceptedResponseBytes+=item.value.byteLength;chunks.push(item.value);
   }
   need(declared===null||bytes===Number(declared),'response_size');if(version)need(bytes===version.size,'version_binding');
   return Buffer.concat(chunks,bytes);
  }catch(error){
   if(signal.aborted||now()>=deadline)throw new AuditError('deadline');
   if(error instanceof AuditError){if(error.code==='storage_http_failed')error.status=int(response?.status,100,599)?response.status:null;throw error;}
   throw new AuditError('storage_read_failed');
  }finally{
   clearTimeout(timer);controller.abort();active--;
   if(reader)void Promise.resolve(reader.cancel()).catch(()=>{});else if(response?.body)void Promise.resolve(response.body.cancel()).catch(()=>{});
  }
 }
 async function readObject(object,version=null){
  try{
   const body=await get(version?{operation:'version',key:object.key,versionId:version.versionId}:{operation:'current',key:object.key},object.type==='cache'?LIMIT.cacheBytes:LIMIT.diagnosticBytes,version);
   const value=json(body),sanitize=object.type==='failure'?sanitizeFailure:object.type==='aggregate'?sanitizeAggregate:sanitizeCache;
   return {slot:object.slot,readStatus:'ok',bodySha256:hash(body),...sanitize(value),
    ...(version?{objectLastModified:iso(version.lastModified),versionSha256:hash(version.versionId)}:{})};
  }catch(error){return {slot:object.slot,...safeError(error)};}
 }
 try{
  need(typeof env.REGCLOUD_S3_ACCESS_KEY_ID==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(env.REGCLOUD_S3_ACCESS_KEY_ID)
   &&typeof env.REGCLOUD_S3_SECRET_ACCESS_KEY==='string'&&env.REGCLOUD_S3_SECRET_ACCESS_KEY.length>=16&&env.REGCLOUD_S3_SECRET_ACCESS_KEY.length<=256,'credentials_missing');
  // Preserve the two volatile diagnostic objects first; only then read fixed successful cache slots.
  report.current.push(...await Promise.all(DIAGNOSTICS.map(object=>readObject(object))));
  for(let index=2;index<OBJECTS.length;index+=LIMIT.concurrency)report.current.push(...await Promise.all(OBJECTS.slice(index,index+LIMIT.concurrency).map(object=>readObject(object))));
  try{
   const config=parseXml(xml(await get({operation:'versioning'},4096)));need(config.name==='VersioningConfiguration','xml_invalid');
   const versioning=field(config,'Status',true);need(versioning===null||['Enabled','Suspended'].includes(versioning),'xml_invalid');
   report.history.versioning=versioning??'never_enabled';
   if(versioning===null)report.history.readStatus='versioning_not_enabled';
   else{
    const pending=[];
    for(const object of DIAGNOSTICS){
     try{
      const listing=parseVersions(xml(await get({operation:'versions',key:object.key},LIMIT.diagnosticBytes)),object.key);
      report.history.listings.push({slot:object.slot,readStatus:'ok',entries:listing.entries,truncated:listing.truncated,
       windowVersions:listing.selected.length+listing.skippedWindowVersions,skippedWindowVersions:listing.skippedWindowVersions});
      pending.push({object,versions:listing.selected});
     }catch(error){report.history.listings.push({slot:object.slot,...safeError(error)});}
    }
    // Round-robin keeps one busy failure key from consuming both objects' history budget.
    while(report.history.versionReads<LIMIT.versionReads&&pending.some(row=>row.versions.length)){
     for(const row of pending){
      if(report.history.versionReads===LIMIT.versionReads)break;if(!row.versions.length)continue;
      report.history.versionReads++;report.history.records.push(await readObject(row.object,row.versions.shift()));
     }
    }
    report.history.boundedHistoryComplete=report.history.listings.length===2&&report.history.listings.every(row=>row.readStatus==='ok'&&!row.truncated&&row.skippedWindowVersions===0)
     &&pending.every(row=>row.versions.length===0)&&report.history.records.every(row=>row.readStatus==='ok');
    report.history.readStatus=report.history.boundedHistoryComplete?'bounded_window_read':'bounded_history_incomplete';
   }
  }catch(error){Object.assign(report.history,safeError(error));}
  const cache=report.current.filter(row=>row.slot.startsWith('chassis-cache-'));
  Object.assign(report.coverage,{slotsRead:cache.length,slotsPresent:cache.filter(row=>row.readStatus==='ok').length,
   validSavedPages:cache.filter(row=>row.readStatus==='ok'&&row.structurallyValid).length,
   savedCodeGroups:cache.filter(row=>row.readStatus==='ok').reduce((sum,row)=>sum+row.codeGroups,0)});
  report.readErrors=[...report.current,...report.history.listings,...report.history.records].filter(row=>!['ok','missing'].includes(row.readStatus))
   .map(row=>({slot:row.slot,readStatus:row.readStatus,httpStatus:row.httpStatus??null}));
  if(!['versioning_not_enabled','bounded_window_read','bounded_history_incomplete'].includes(report.history.readStatus))report.readErrors.push({slot:'history',readStatus:report.history.readStatus,httpStatus:report.history.httpStatus??null});
  report.status=report.readErrors.length?'completed_with_read_errors':'complete';
 }catch(error){report.errorCode=error instanceof AuditError?error.code:'diagnostic_failed';}
 finally{clearTimeout(globalTimer);globalController.abort();report.finishedAt=new Date(now()).toISOString();}
 return report;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 let report;
 try{
  need(process.argv.length===3&&['--verify','--run'].includes(process.argv[2]),'invocation_rejected');
  const invocation=verifyInvocation();
  report=process.argv[2]==='--verify'?{version:1,kind:'japan-chassis-saved-audit-invocation-v1',verified:true,...invocation,supplierRequests:0,writes:0}
   :{...await diagnose(),invocation};
 }catch(error){report={version:1,kind:'japan-chassis-saved-audit-20261202-v1',status:'diagnostic_failed',errorCode:error instanceof AuditError?error.code:'invocation_rejected',supplierRequests:0,writes:0};}
 let output=JSON.stringify(report);
 if(Buffer.byteLength(output)>LIMIT.outputBytes){output='{"version":1,"status":"diagnostic_failed","errorCode":"output_limit","supplierRequests":0,"writes":0}';process.exitCode=1;}
 else if(report.status&&report.status!=='complete')process.exitCode=1;
 process.stdout.write(output+'\n');
}
