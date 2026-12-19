import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {openGeorgiaProviderPreservingPreparationSource} from './georgia-provider-preserving-source.mjs';

const identity=Object.freeze({runId:'50369168866',attempt:'1',revision:'eaffc925be7d57a8a8afd1260b19aeb5da351005'});
const collection='3a810530b43a340604397d9c4280d9eeffb255727a6c45cbae8f8e145f97735a';
const descriptor='d633bbc3ddcf26159599890a878d928e29f700520e5c49a3e4931723dd552d07';
const provider='17287d36d352cadae95ae2a4de100792996afc482f69a6ad1b16f6fafc07c6b4';
const source=parserSourceRoot('georgia',identity);
const auto=parserProviderSourceRoot('georgia',identity,'autopapa_georgia_open');
const bucket='https://s3.regru.cloud/avtocena-staging-8120751';
const prefix=bucket+'/migration-staging/full-20261011/';
const maxGets=13000,maxBytes=4096*1024**2;
const need=ok=>{if(!ok)throw Error('georgia_replay_binding');};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function verify(){
 const env=process.env;
 need(env.GITHUB_ACTIONS==='true'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_JOB==='inspect'
  &&env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-43-replay.yml@refs/heads/main'
  &&/^[1-9]\d*$/.test(env.GITHUB_RUN_ID??''));
 return verifyReadonlyInvocation({root:fileURLToPath(new URL('../../',import.meta.url)),env,
  markerPath:'.github/market-runs/georgia-43-replay-readonly.json',operation:'inspect-georgia-43-replay-50369168866'});
}
export function allowedKey(key){
 if(typeof key!=='string'||!key.startsWith(source)||/[^a-z0-9_./-]/.test(key))return false;
 const isAuto=key.startsWith(auto),relative=key.slice(isAuto?auto.length:source.length);
 if(['collection.json','invocation.json'].includes(relative))return true;
 const m=/^(raw|response-receipts)\/(autopapa-list|retained-myauto)\/([1-9]\d{0,3})\.(bin|json)$/.exec(relative);
 return !!m&&m[2]===(isAuto?'autopapa-list':'retained-myauto')&&Number(m[3])<=(isAuto?1464:64)
  &&m[4]===(m[1]==='raw'?'bin':'json');
}
export function readFence(fetcher,clock=Date.now){
 const deadlineAt=clock()+60*60*1000;
 let gets=0;
 return {deadlineAt,count:()=>gets,async fetch(url,init){
  need(init.method==='GET'&&init.body===undefined&&init.redirect==='error'&&clock()<deadlineAt&&gets<maxGets);
  const key=url.startsWith(prefix)?url.slice(prefix.length).replace(/\?acl=$/,''):'';
  need(url===bucket+'?acl='||url===bucket+'?policy='||allowedKey(key));
  gets++;
  return fetcher(url,{...init,credentials:'omit',cache:'no-store'});
 }};
}
const fields=['year','sourcePrice','mileageKm','fuel','transmission','bodyType','drive','engineCc','powerHp','powerKw'];
export function sample(offer){
 const values={};
 for(const key of fields){
  const v=offer[key];
  values[key]=Number.isFinite(v)?v:typeof v==='string'&&/^(petrol|gasoline|diesel|hybrid|electric|automatic|manual|cvt|dct|suv|awd|fwd|rwd|4wd)$/i.test(v)?v:null;
 }
 return {...values,usd:offer.sourceCurrency==='USD',listingImages:offer.images.length};
}
export async function inspect({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const fence=readFence(fetcher,clock);
 const report={version:1,kind:'georgia-43-replay-readonly-v1',identity,rawReplayVerified:false,completed:false,
  publicationAuthority:false,marketCoverageComplete:false,storageWrites:0,providerRequests:0,hostRequests:0,
  baselineApplied:false,pricingApplied:false,objects:0,bytes:0,maxGets,maxBytes,phase:'storage'};
 try{
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  // Native replay reopens each object with private ACL checks on both passes.
  const seen=new Set();
  const reader=root=>Object.freeze({root,assertPrivateBucket:()=>storage.assertPrivateBucket(),async read(key){
   need(allowedKey(key)&&key.startsWith(root)&&clock()<fence.deadlineAt);
   const row=await storage.read(key,{deadlineAt:fence.deadlineAt});
   need(row.found&&row.data instanceof Uint8Array&&report.bytes+row.data.length<=maxBytes);
   report.bytes+=row.data.length;report.objects++;seen.add(key);
   return row.data;
  }});
  report.phase='replay';
  const opened=await openGeorgiaProviderPreservingPreparationSource({identity,storage:reader(source),
   expectedCollectionSha256:collection,openProviderStorage:async ref=>{
    need(ref.sourceRoot===auto&&ref.collectionSha256===provider);return reader(auto);
   }});
  need(digest(opened.source)===descriptor&&opened.source.sourceCount===14558&&opened.source.totalPageCount===1464);
  for(let n=1;n<=1464;n++)need(seen.has(auto+'raw/autopapa-list/'+n+'.bin')&&seen.has(auto+'response-receipts/autopapa-list/'+n+'.json'));
  Object.assign(report,{rawReplayVerified:true,collection,descriptor,provider,pages:1464,sourceObservedAt:opened.source.sourceObservedAt,phase:'normalize'});
  const normalized=await opened.normalize(null);
  const present=Object.fromEntries(fields.map(k=>[k,0])),mazda=[],trailblazer=[];
  let mazdaCount=0;
  for await(const {offer} of normalized.rows){
   for(const key of fields)if(offer[key]!=null&&offer[key]!=='')present[key]++;
   if(offer.sourceId!=='autopapa_georgia_open')continue;
   if(offer.sourceOfferId==='900410')trailblazer.push({...sample(offer),matches:/^chevrolet$/i.test(offer.make)&&/^trail[ -]?blazer$/i.test(offer.model)});
   if(/^mazda$/i.test(offer.make)&&/^cx[ -]?5$/i.test(offer.model)&&offer.year===2026){
    mazdaCount++;if(mazda.length<3)mazda.push(sample(offer));
   }
  }
  const result=normalized.getCompletion();
  need(result.normalizationComplete&&result.rows===14558&&result.retainedRows===0&&clock()<fence.deadlineAt);
  Object.assign(report,{phase:'complete',completed:true,rows:result.rows,retainedMyAuto:result.retainedRows,
   present,trailblazer,mazdaCount,mazda});
 }catch{report.error='georgia_43_replay_unverified';}
 report.gets=fence.count();return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]));
  const invocation=verify();
  const result=process.argv[2]==='--verify'?{verified:true}:await inspect();
  need(digest(verify())===digest(invocation));
  process.stdout.write(JSON.stringify({...result,invocation})+'\n');
  if(!result.verified&&!result.completed)process.exitCode=1;
 }catch{process.stdout.write('{"completed":false}\n');process.exitCode=1;}
}
