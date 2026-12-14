import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {sshArguments} from './runtime-coordination-locks-readonly-entry.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const PROFILE=Object.freeze({
 marker:'.github/market-runs/catalog-next-georgia-myauto-access.json',
 operation:'observe-myauto-pages-1-and-6-access-v1',
 workflow:'.github/workflows/catalog-next-georgia-myauto-access.yml',
 host:'scripts/catalog-next/georgia-myauto-access-host.py',
 hostSha256:'403ff09c2a8cdda781cdc396c70200af27338fa423459f4ea38ab9711485770a',
 knownHosts:'docs/operations/regcloud-staging-known-hosts',
 knownHostsSha256:'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
 sourceId:'myauto_georgia_list',report:'catalog-next-georgia-myauto-access-report.json',
});
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('myauto_access_'+code);};
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).sort().join(',')===[...keys].sort().join(',');
const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
 &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const mime=new Set(['text/html','application/xhtml+xml','application/json','application/ld+json','text/plain','application/octet-stream','other','missing']);
const encodings=new Set(['identity','gzip','br','deflate','zstd','other','missing']);
const outcomes=new Set(['listing_response','unexpected_response','unauthorized','forbidden','rate_limited','redirect_not_followed',
 'http_not_successful','response_too_large','response_incomplete','request_timeout','transport_error']);
const errors=new Set(['owner_disabled','owner_unverified','source_changed','source','credentials','transport','host_report','report']);
const safe=error=>{
 const message=error&&['object','function'].includes(typeof error)&&!types.isProxy(error)
  ?Object.getOwnPropertyDescriptor(error,'message')?.value:undefined;
 return typeof message==='string'&&errors.has(message.slice('myauto_access_'.length))&&message.startsWith('myauto_access_')
  ?message:'myauto_access_failed';
};

function pinned(root,filename,expected){
 const fd=fs.openSync(path.join(root,filename),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const before=fs.fstatSync(fd);need(before.isFile()&&before.nlink===1&&before.size>0&&before.size<=128*1024,'source');
  const raw=fs.readFileSync(fd),after=fs.fstatSync(fd);
  need(hash(raw)===expected&&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'source');return raw;
 }finally{fs.closeSync(fd);}
}
export function verifyMyAutoAccessInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_JOB==='observe'
  &&environment.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/'+PROFILE.workflow+'@refs/heads/main'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'invocation');
 const invocation=verifyReadonlyInvocation({root,env:environment,markerPath:PROFILE.marker,operation:PROFILE.operation});
 return {invocation,host:pinned(root,PROFILE.host,PROFILE.hostSha256),knownHosts:pinned(root,PROFILE.knownHosts,PROFILE.knownHostsSha256)};
}

export function checkedMyAutoAccessObservation(value,page){
 need([1,6].includes(page)&&exact(value,['version','kind','page','startedAt','observedAt','requestAttempted','httpStatus',
  'contentType','contentEncoding','bodyComplete','bodyBytes','bodySha256','listing','outcome'])&&value.version===1
  &&value.kind==='georgia-myauto-access-http-v1'&&value.page===page&&date(value.startedAt)&&date(value.observedAt)
  &&Date.parse(value.startedAt)<=Date.parse(value.observedAt)&&typeof value.requestAttempted==='boolean'
  &&typeof value.bodyComplete==='boolean'&&outcomes.has(value.outcome),'host_report');
 need(value.httpStatus===null?value.contentType===null&&value.contentEncoding===null:
  Number.isInteger(value.httpStatus)&&value.httpStatus>=100&&value.httpStatus<=599&&mime.has(value.contentType)&&encodings.has(value.contentEncoding),'host_report');
 need(value.bodyComplete?value.requestAttempted&&value.httpStatus!==null&&natural(value.bodyBytes)&&value.bodyBytes<=32*1024**2
  &&typeof value.bodySha256==='string'&&/^[a-f0-9]{64}$/.test(value.bodySha256):value.bodyBytes===null&&value.bodySha256===null,'host_report');
 need(value.requestAttempted||value.httpStatus===null&&!value.bodyComplete&&value.outcome==='transport_error','host_report');
 if(value.outcome==='listing_response'){
  const listing=value.listing;
  need(value.bodyComplete&&value.httpStatus===200&&value.contentType==='application/json'
   &&['identity','missing','gzip'].includes(value.contentEncoding)&&exact(listing,['rows','total','perPage','currentPage','lastPage'])
   &&Object.values(listing).every(natural)&&listing.perPage>0&&listing.currentPage===page&&page<=listing.lastPage
   &&listing.lastPage===Math.max(1,Math.ceil(listing.total/listing.perPage))
   &&listing.rows===(page===listing.lastPage?listing.total-(page-1)*listing.perPage:listing.perPage),'host_report');
 }else need(value.listing===null,'host_report');
 if(value.bodyComplete&&value.httpStatus!==200){
  const outcome=({401:'unauthorized',403:'forbidden',429:'rate_limited'})[value.httpStatus]
   ||(value.httpStatus>=300&&value.httpStatus<400?'redirect_not_followed':'http_not_successful');
  need(value.outcome===outcome,'host_report');
 }
 if(['unauthorized','forbidden','rate_limited','redirect_not_followed','http_not_successful'].includes(value.outcome))
  need(value.bodyComplete&&value.httpStatus!==200,'host_report');
 if(value.outcome==='unexpected_response')need(value.httpStatus===200&&value.bodyComplete,'host_report');
 need(Buffer.byteLength(JSON.stringify(value))<=2048,'host_report');return value;
}

export function myAutoAccessRemoteCommand(host,page){
 need([1,6].includes(page)&&Buffer.isBuffer(host)&&hash(host)===PROFILE.hostSha256,'source');
 const bootstrap='import hashlib,sys;raw=sys.stdin.buffer.read('+(host.length+1)+');assert len(raw)=='+host.length
  +';assert hashlib.sha256(raw).hexdigest()=='+quote(PROFILE.hostSha256)+';scope={"__name__":"__reviewed_myauto_access__"};'
  +'exec(compile(raw,"<reviewed-myauto-access>","exec"),scope);sys.exit(scope["host_main"]('+page+'))';
 return '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
}
export function executeMyAutoAccess({host,knownHosts,privateKey,page,spawnImpl=spawnSync}){
 need(typeof privateKey==='string'&&privateKey.length>0&&privateKey.length<=32768&&Buffer.isBuffer(knownHosts)
  &&hash(knownHosts)===PROFILE.knownHostsSha256,'credentials');
 const command=myAutoAccessRemoteCommand(host,page),directory=fs.mkdtempSync(path.join(os.tmpdir(),'myauto-access-'));
 fs.chmodSync(directory,0o700);
 try{
  const key=path.join(directory,'key'),known=path.join(directory,'known_hosts');
  fs.writeFileSync(key,privateKey+'\n',{flag:'wx',mode:0o600});fs.writeFileSync(known,knownHosts,{flag:'wx',mode:0o600});
  const result=spawnImpl('/usr/bin/ssh',sshArguments(key,known,command),{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},
   input:host,timeout:45000,stdio:['pipe','pipe','pipe'],maxBuffer:8192});
  need(!result.error&&result.status===0&&Buffer.isBuffer(result.stdout)&&result.stdout.length<=2048,'transport');
  let value;try{value=JSON.parse(result.stdout.toString('utf8'));}catch{throw Error('myauto_access_host_report');}
  return checkedMyAutoAccessObservation(value,page);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
}

export async function runMyAutoAccessObservation({root=ROOT,environment=process.env,assertEnabled,
 createControls=createParserMarketRegStorage,execute=executeMyAutoAccess,clock=()=>new Date().toISOString()}={}){
 const checked=verifyMyAutoAccessInvocation({root,environment});
 const report={version:1,kind:'georgia-myauto-access-diagnostic-v1',invocation:checked.invocation,
  runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,startedAt:clock(),finishedAt:null,
  diagnosticOnly:true,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,
  storageWrites:0,hostCatalogWrites:0,runtimeChanged:false,providerRequests:0,hostSessions:0,ownerControlReads:0,
  pages:[],pageSixListingObserved:false,completed:false,stopReason:null,errorCode:null};
 try{
  const fresh=()=>{
   let current;try{current=verifyMyAutoAccessInvocation({root,environment}).invocation;}catch{throw Error('myauto_access_source_changed');}
   need(JSON.stringify(current)===JSON.stringify(checked.invocation),'source_changed');
  };
  if(!assertEnabled){
   const controls=createControls({market:'georgia',environment});need((await controls.assertPrivateBucket())?.verified===true,'owner_unverified');
   const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
    import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
   assertEnabled=async()=>collectionEnabled(validateCollectionControls(await controls.readControls()),PROFILE.sourceId);
  }
  const guard=async()=>{
   fresh();report.ownerControlReads++;let enabled;
   try{enabled=await assertEnabled(PROFILE.sourceId);}catch{throw Error('myauto_access_owner_unverified');}
   need(enabled===true,'owner_disabled');fresh();
  };
  for(const page of [1,6]){
   await guard();
   report.hostSessions++;
   // Until the exact remote report arrives, a failed SSH transport cannot
   // establish whether its one permitted provider request was sent.
   report.providerRequests=null;
   const observation=checkedMyAutoAccessObservation(await execute({...checked,page,privateKey:environment.SSH_PRIVATE_KEY}),page);
   report.pages.push(observation);report.providerRequests=report.pages.filter(row=>row.requestAttempted).length;
   await guard();
   if(observation.outcome!=='listing_response'){report.stopReason='page_'+page+'_'+observation.outcome;break;}
   if(page===1&&observation.listing.lastPage<6){report.stopReason='listing_has_fewer_than_6_pages';break;}
   if(page===6){report.pageSixListingObserved=true;report.stopReason='page_6_listing_observed';}
  }
  report.completed=true;
 }catch(error){report.errorCode=safe(error);report.stopReason='diagnostic_incomplete';}
 report.finishedAt=clock();need(Buffer.byteLength(JSON.stringify(report))<=8192,'report');return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'invocation');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,invocation:verifyMyAutoAccessInvocation().invocation})+'\n');
  else{
   const report=await runMyAutoAccessObservation(),bytes=Buffer.from(JSON.stringify(report)+'\n');
   fs.writeFileSync(PROFILE.report,bytes,{flag:'wx',mode:0o600});
   fs.writeFileSync(PROFILE.report+'.sha256',hash(bytes)+'  '+PROFILE.report+'\n',{flag:'wx',mode:0o600});
   process.stdout.write(JSON.stringify({kind:report.kind,completed:report.completed,providerRequests:report.providerRequests,
    pageSixListingObserved:report.pageSixListingObserved,stopReason:report.stopReason,errorCode:report.errorCode,reportSha256:hash(bytes)})+'\n');
   if(!report.completed)process.exitCode=1;
  }
 }catch{process.stdout.write(JSON.stringify({completed:false,errorCode:'myauto_access_entry_failed',publicationAuthority:false})+'\n');process.exitCode=1;}
}
