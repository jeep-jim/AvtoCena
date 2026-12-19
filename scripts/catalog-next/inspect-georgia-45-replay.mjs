import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {TARGET,verifyCheckpointInvocation,inspectCheckpoint} from './inspect-georgia-source-checkpoint.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {openGeorgiaProviderPreservingPreparationSource} from './georgia-provider-preserving-source.mjs';
import {sample} from './inspect-georgia-43-replay.mjs';

// No run, key, URL or checksum is accepted from the marker. The two retry
// responses are retained evidence, not two more successful inventory pages.
const root=parserSourceRoot('georgia',TARGET),auto=parserProviderSourceRoot('georgia',TARGET,'autopapa_georgia_open');
const bucket='https://s3.regru.cloud/avtocena-staging-8120751',prefix=bucket+'/migration-staging/full-20261011/';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error('georgia45_'+code);};
const attempts=1466,pages=1464,rows=14558,maxGets=13000,maxBytes=4096*1024**2;
export function fresh(observed,now){
 const at=Date.parse(observed);
 return at>=Date.parse('2026-12-19T12:43:00Z')&&at<=Date.parse('2026-12-19T16:42:00Z')&&at<=now&&now-at<48*3600000;
}
export function allowedKey(key){
 if(typeof key!=='string'||!key.startsWith(root)||/[^a-z0-9_./-]/.test(key))return false;
 const provider=key.startsWith(auto),name=key.slice(provider?auto.length:root.length);
 if(['collection.json','invocation.json'].includes(name))return true;
 const m=/^(raw|response-receipts)\/(autopapa-list|retained-myauto)\/([1-9]\d{0,3})\.(bin|json)$/.exec(name);
 return !!m&&m[2]===(provider?'autopapa-list':'retained-myauto')&&Number(m[3])<=(provider?attempts:64)
  &&m[4]===(m[1]==='raw'?'bin':'json');
}
export function readFence(fetcher,clock=Date.now){
 const deadlineAt=clock()+3600000;
 let gets=0;
 return {deadlineAt,count:()=>gets,async fetch(url,init){
  need(init.method==='GET'&&init.body===undefined&&init.redirect==='error'&&clock()<deadlineAt&&gets<maxGets,'scope');
  const key=url.startsWith(prefix)?url.slice(prefix.length).replace(/\?acl=$/,''):'';
  need(url===bucket+'?acl='||url===bucket+'?policy='||allowedKey(key),'key');
  gets++;
  return fetcher(url,{...init,credentials:'omit',cache:'no-store'});
 }};
}
export function checkReceipt(n,r){
 const retry=n===244||n===247;
 need(Number.isInteger(n)&&n>0&&n<=attempts&&r.sequence===n&&r.sourcePageNumber===n-Number(n>244)-Number(n>247)
  &&r.attemptNumber===(n===245||n===248?2:1)&&r.response.httpStatus===(retry?503:200),'sequence');
}
export async function inspect({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const fence=readFence(fetcher,clock);
 const report={kind:'georgia-45-replay-readonly-v1',version:1,target:TARGET,completed:false,rawReplayVerified:false,
  publicationAuthority:false,withdrawalAuthority:false,marketCoverageComplete:false,storageWrites:0,providerRequests:0,
  hostRequests:0,pricingApplied:false,baselineApplied:false,objects:0,bytes:0,maxGets,maxBytes,phase:'checkpoint'};
 try{
  const cp=await inspectCheckpoint({environment,fetcher:fence.fetch,clock});
  report.checkpoint=cp;
  need(cp.completed&&cp.metadataVerified&&cp.requests.gets===10&&cp.pageCount===pages&&cp.sourceCount===rows
   &&fresh(cp.sourceObservedAt,clock())&&cp.sourceCoverage[1].sourceCount===0,'checkpoint');
  report.phase='replay';report.bytes=cp.requests.responseBytes;
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  const seen=new Set();
  const reader=base=>({root:base,assertPrivateBucket:()=>storage.assertPrivateBucket(),async read(key){
   need(allowedKey(key)&&key.startsWith(base)&&clock()<fence.deadlineAt,'read');
   const row=await storage.read(key,{deadlineAt:fence.deadlineAt});
   need(row.found&&row.data instanceof Uint8Array&&report.bytes+row.data.length<=maxBytes,'object');
   report.bytes+=row.data.length;report.objects++;seen.add(key);
   if(key.startsWith(auto+'response-receipts/autopapa-list/'))
    checkReceipt(Number(key.split('/').at(-1).split('.')[0]),JSON.parse(Buffer.from(row.data).toString('utf8')));
   return row.data;
  }});
  const opened=await openGeorgiaProviderPreservingPreparationSource({identity:TARGET,storage:reader(root),
   expectedCollectionSha256:cp.sourceCollectionSha256,openProviderStorage:async ref=>{
    need(ref.sourceRoot===auto&&ref.collectionSha256===cp.providerCollectionSha256,'provider');return reader(auto);
   }});
  need(digest(opened.source)===cp.sourceDescriptorSha256&&opened.source.providers[0].paginationProof.requestCount===attempts,'descriptor');
  for(let n=1;n<=attempts;n++)need(seen.has(auto+'raw/autopapa-list/'+n+'.bin')&&
   seen.has(auto+'response-receipts/autopapa-list/'+n+'.json'),'coverage');
  report.phase='normalize';
  const normalized=await opened.normalize(null),samples={},present={year:0,sourcePrice:0,mileageKm:0,fuel:0,
   transmission:0,bodyType:0,drive:0,engineCc:0,powerHp:0,powerKw:0};
  for await(const {offer} of normalized.rows){
   for(const k of Object.keys(present))if(offer[k]!=null&&offer[k]!=='')present[k]++;
   if(offer.sourceId==='autopapa_georgia_open'&&['900410','913483','951653'].includes(offer.sourceOfferId))
    samples[offer.sourceOfferId]=sample(offer);
  }
  const result=normalized.getCompletion();
  need(result.normalizationComplete&&result.rows===rows&&result.retainedRows===0&&result.collectionSha256===cp.sourceCollectionSha256
   &&clock()<fence.deadlineAt&&fresh(cp.sourceObservedAt,clock()),'reconciliation');
  Object.assign(report,{phase:'complete',completed:true,rawReplayVerified:true,attempts,pages,rows,rawRows:opened.source.providers[0].rawRows,present,samples});
 }catch(error){
  report.errorCode=/^georgia45_[a-z_]+$/.test(error?.message)?error.message:'georgia45_unverified';
 }
 report.gets=fence.count();return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'mode');
  const invocation=verifyCheckpointInvocation();
  const result=process.argv[2]==='--verify'?{verified:true}:await inspect();
  need(digest(verifyCheckpointInvocation())===digest(invocation),'invocation');
  process.stdout.write(JSON.stringify({...result,invocation})+'\n');
  if(!result.verified&&!result.completed)process.exitCode=1;
 }catch{process.stdout.write('{"completed":false}\n');process.exitCode=1;}
}
