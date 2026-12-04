import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createKoreaRegStorage} from './korea-reg-storage.mjs';
import {assertKoreaCollectionEnabled} from './korea-source-adapter.mjs';

// Bounded discovery on the existing supplier account. No catalog/state/host
// writes, raw listing output, arbitrary URL, redirect or credential rotation.
const need=(v,c)=>{if(!v)throw Error('korea_export_probe_'+c);};
// Existing Encar API origin; export paths remain explicit discovery candidates.
const origin='https://api1.auto-api.com';
const report={version:1,kind:'korea-export-readonly-v1',originKind:'existing_api_host',completed:false,requests:[],catalogWrites:0};
const storage=createKoreaRegStorage({environment:process.env});
const policy=JSON.parse(await fs.readFile('data/catalog/refresh-policy-v1.json','utf8'));
const allowedPath=target=>/^\/(?:encar\/)?(?:20\d\d-\d\d-\d\d\/(?:all_active\.json|active_offer\.csv)|)$/.test(target);
const transportCodes=new Set(['ENOTFOUND','EAI_AGAIN','ECONNRESET','ECONNREFUSED','ETIMEDOUT','EPIPE','ENETUNREACH','EHOSTUNREACH',
  'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','UND_ERR_ABORTED',
  'ERR_TLS_CERT_ALTNAME_INVALID','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','ERR_SSL_WRONG_VERSION_NUMBER']);
const errorNames=new Set(['Error','TypeError','RangeError','SyntaxError','AbortError','TimeoutError']);
let phase='invocation';
let count=0;
async function read(target,method='HEAD',sample=false,allowRedirect=true){
  need(++count<=8,'request_budget');
  need(allowedPath(target),'path');
  phase='owner_controls';
  assertKoreaCollectionEnabled(await storage.readControls(),policy);
  const headers={authorization:'Basic '+Buffer.from('admin:'+process.env.AUTO_API_EXPORT_PASSWORD).toString('base64'),
    'accept-encoding':'identity'};
  if(sample)headers.range='bytes=0-262143';
  phase='supplier_headers';
  const response=await fetch(origin+target,{method,headers,redirect:'manual',signal:AbortSignal.timeout(30000)});
  const row={path:target,method,status:response.status};
  for(const key of ['content-length','content-type','content-range','etag','last-modified']){
    const value=response.headers.get(key);if(value&&value.length<200&&!/[\r\n]/.test(value))row[key]=value;
  }
  report.requests.push(row);
  process.stdout.write(JSON.stringify({phase:'korea_export_probe_headers',...row})+'\n');
  if([301,302,303,307,308].includes(response.status)){
    let next;
    try{next=new URL(response.headers.get('location')??'',origin+target);}catch{}
    const permitted=allowRedirect&&next?.origin===origin&&next.protocol==='https:'&&!next.username&&!next.password
      &&!next.search&&!next.hash&&next.pathname!==target&&allowedPath(next.pathname);
    row.redirectFollowed=Boolean(permitted);
    if(permitted)row.redirectPath=next.pathname;
    else row.redirectDenied=true;
    await response.body?.cancel();
    if(permitted)return read(next.pathname,method,sample,false);
    return row;
  }
  phase='supplier_body';
  if(method==='GET'&&response.status===200&&target.endsWith('/')){
    const chunks=[];let bytes=0;for await(const part of response.body){bytes+=part.length;if(bytes>256*1024)break;chunks.push(part);}
    const html=Buffer.concat(chunks).toString();
    row.links=[...html.matchAll(/href=["']([^"']+)["']/g)].map(m=>m[1]).filter(s=>/^(?:\/?encar\/|20\d\d-\d\d-\d\d\/|(?:all_active\.(?:json|csv)|active_offer\.csv))$/.test(s)).slice(-10);
  }else if(method==='GET'&&[200,206].includes(response.status)&&sample){
    const chunks=[];let bytes=0;for await(const part of response.body){const take=part.subarray(0,Math.max(0,262144-bytes));chunks.push(take);bytes+=take.length;if(bytes>=262144)break;}
    const text=Buffer.concat(chunks).toString();row.sampleBytes=bytes;
    if(target.endsWith('.csv'))row.columns=text.split(/\r?\n/,1)[0].split('|').map(s=>s.replace(/^"|"$/g,'')).filter(s=>/^[a-zA-Z_][a-zA-Z0-9_.]{0,100}$/.test(s)).slice(0,200);
    else row.keys=[...new Set([...text.matchAll(/"([a-z_][a-z0-9_]{0,80})"\s*:/g)].map(m=>m[1]))].slice(0,200);
    row.reports={history:/["|]history["|]/.test(text),inspection:/["|]inspection["|]/.test(text),diagnosis:/["|]diagnosis["|]/.test(text)};
  }else await response.body?.cancel();
  process.stdout.write(JSON.stringify({phase:'korea_export_probe',...row})+'\n');
  need(response.status!==401&&response.status!==403,'account_access_denied');return row;
}
try{
  need(process.env.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'&&process.env.GITHUB_REPOSITORY_ID==='1289722938'
    &&process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_RUN_ATTEMPT==='1','invocation');
  need(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()===process.env.GITHUB_SHA,'head');
  execFileSync('git',['diff','--quiet','HEAD','--']);
  need(typeof process.env.AUTO_API_EXPORT_PASSWORD==='string'&&process.env.AUTO_API_EXPORT_PASSWORD.length>0,'password_missing');
  phase='bucket_privacy';await storage.assertPrivateBucket();
  const account=await read('/','GET');
  const directory=account.path==='/encar/'?account:await read('/encar/','GET');
  report.encarDirectoryListed=Boolean(account.links?.some(s=>s==='encar/'||s==='/encar/'));
  const today=new Date(),yesterday=new Date(Date.now()-86400000);
  const dates=[today,yesterday].map(d=>d.toISOString().slice(0,10));
  const listed=(directory.links??[]).filter(s=>/^20\d\d-\d\d-\d\d\/$/.test(s)).map(s=>s.slice(0,-1)).filter(s=>dates.includes(s));
  const candidates=[...new Set([...listed,...dates])].map(d=>'/encar/'+d+'/active_offer.csv');
  candidates.push('/'+dates[1]+'/all_active.json');
  for(const candidate of candidates){
    const result=await read(candidate);
    if(result.status===200){const sample=await read(result.path,'GET',true);if([200,206].includes(sample.status)&&sample.sampleBytes>0){report.availablePath=sample.path;break;}}
  }
  report.completed=true;
}catch(error){
  report.failedPhase=phase;
  report.errorCode=typeof error?.message==='string'&&/^(?:korea_export_probe|korea_source|korea_storage)_[a-z0-9_:-]{1,120}$/.test(error.message)?error.message:'korea_export_probe_failed';
  report.errorName=errorNames.has(error?.name)?error.name:'UnknownError';
  const code=[error?.code,error?.cause?.code].find(value=>typeof value==='string'&&transportCodes.has(value));
  report.transportCode=code??'UNCLASSIFIED';
  const d=error?.storageDiagnostic;
  if(['GET','HEAD'].includes(d?.method)&&['storage','controls','lease','source'].includes(d?.area)
    &&Number.isSafeInteger(d?.attempts)&&d.attempts>=0&&d.attempts<=3){
    if(Number.isSafeInteger(d.httpStatus)&&d.httpStatus>=100&&d.httpStatus<=599&&d.transportCode===undefined)
      report.storageDiagnostic={method:d.method,area:d.area,httpStatus:d.httpStatus,attempts:d.attempts};
    else if(typeof d.transportCode==='string'&&(transportCodes.has(d.transportCode)||['TIMEOUT','DEADLINE','UNCLASSIFIED'].includes(d.transportCode))&&d.httpStatus===undefined)
      report.storageDiagnostic={method:d.method,area:d.area,transportCode:d.transportCode,attempts:d.attempts};
  }
}
await fs.writeFile('korea-export-readonly-report.json',JSON.stringify(report,null,2));
process.stdout.write(JSON.stringify(report)+'\n');
if(!report.completed)process.exitCode=1;
