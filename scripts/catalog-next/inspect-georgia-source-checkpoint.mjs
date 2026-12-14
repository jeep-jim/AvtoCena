import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {AUTOPAPA_PROVIDER_SCOPE_SHA256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,
 AUTOPAPA_SPARSE_PROVIDER_SCOPE_SHA256,AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256} from './georgia-autopapa-provider-source.mjs';

// Inspect the completed source of the actual failed ordinary cycle only.
// These four metadata objects do not grant preparation/publication authority.
export const TARGET=Object.freeze({runId:'49158843910',attempt:'1',revision:'2f089caaaff5f0a78518999e1be211f197c292f0'});
export const MARKER='.github/market-runs/georgia-source-checkpoint-readonly.json';
export const OPERATION='inspect-georgia-source-checkpoint-49158843910';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-source-checkpoint.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),AUTO='autopapa_georgia_open',MY='myauto_georgia_list';
const SOURCE=parserSourceRoot('georgia',TARGET),PROVIDER=parserProviderSourceRoot('georgia',TARGET,AUTO);
export const KEYS=Object.freeze([SOURCE+'invocation.json',SOURCE+'collection.json',PROVIDER+'invocation.json',PROVIDER+'collection.json']);
const LABELS=['assemblyInvocation','assemblyCollection','providerInvocation','providerCollection'];
const ORIGIN='https://s3.regru.cloud',BUCKET='/avtocena-staging-8120751',PREFIX=BUCKET+'/migration-staging/full-20261011/';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const digest=value=>hash(JSON.stringify(value)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_checkpoint_'+code);};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const pin=(key,bytes)=>({key,bytes:bytes.length,sha256:hash(bytes)});
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;

export function verifyCheckpointInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

export function projectCheckpoint(bytes,{now=Date.now()}={}){
 need(Array.isArray(bytes)&&bytes.length===4,'objects');
 const [inv,c,providerInv,p]=bytes.map(value=>{
  need(value instanceof Uint8Array&&value.length>0&&value.length<=16*1024**2,'size');
  const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(value));
  need(json(parsed).equals(Buffer.from(value)),'canonical');return parsed;
 });
 need(exact(c,['version','kind','market','identity','invocation','autoPapaReference','freshProvider','providerInventory',
  'retainedBaseline','baselineSummary','retainedObjects','assembledAt','assemblyComplete','marketCoverageComplete','publicationAuthority','withdrawalAuthority'])
  &&c.version===2&&c.kind==='georgia-provider-preserving-collection-v2'&&c.market==='georgia'&&same(c.identity,TARGET)
  &&c.assemblyComplete===true&&c.marketCoverageComplete===false&&c.publicationAuthority===false&&c.withdrawalAuthority===false
  &&iso(c.assembledAt)&&Date.parse(c.assembledAt)<=now&&Array.isArray(c.retainedObjects)&&Array.isArray(c.providerInventory),'assembly');
 need(same(c.invocation,pin(KEYS[0],bytes[0]))&&exact(inv,['version','kind','identity','autoPapaReference',
  'retainedBaselineSha256','startedAt','captureNonce'])&&inv.version===2&&inv.kind==='georgia-provider-preserving-invocation-v2'
  &&same(inv.identity,TARGET)&&same(inv.autoPapaReference,c.autoPapaReference)
  &&inv.retainedBaselineSha256===digest(c.retainedBaseline)&&iso(inv.startedAt)&&inv.startedAt<=c.assembledAt
  &&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(inv.captureNonce??''),'assembly_invocation');
 const ref={sourceId:AUTO,identity:{...TARGET},sourceRoot:PROVIDER,collectionSha256:hash(bytes[3])};
 need(same(c.autoPapaReference,ref),'provider_reference');
 const knownScopes=[AUTOPAPA_PROVIDER_SCOPE_SHA256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,
  AUTOPAPA_SPARSE_PROVIDER_SCOPE_SHA256,AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256];
 const metaKeys=['version','kind','market','sourceId','identity','scopeSha256'];
 const bound=(value,kind,keys)=>exact(value,[...metaKeys,...keys])&&value.version===2&&value.kind===kind
  &&value.market==='georgia'&&value.sourceId===AUTO&&same(value.identity,TARGET)&&knownScopes.includes(value.scopeSha256);
 need(bound(p,'georgia-provider-source-collection-v2',['invocation','sourceStartedAt','sourceObservedAt','sourceFinishedAt',
  'responses','captureComplete','marketCoverageComplete','providers','paginationProof'])&&p.captureComplete===true
  &&p.marketCoverageComplete===false&&Array.isArray(p.responses)&&p.responses.length>0
  &&[p.sourceStartedAt,p.sourceObservedAt,p.sourceFinishedAt].every(iso)
  &&p.sourceStartedAt<=p.sourceObservedAt&&p.sourceObservedAt<=p.sourceFinishedAt&&p.sourceFinishedAt<=c.assembledAt,'provider_collection');
 need(bound(providerInv,'georgia-provider-source-invocation-v2',['scope','sourceStartedAt','captureNonce'])
  &&providerInv.scopeSha256===p.scopeSha256&&hash(json(providerInv.scope))===p.scopeSha256
  &&providerInv.sourceStartedAt===p.sourceStartedAt&&same(p.invocation,pin(KEYS[2],bytes[2]))
  &&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(providerInv.captureNonce??''),'provider_invocation');
 const fresh={...p.providers?.[0],sourceStartedAt:p.sourceStartedAt,sourceObservedAt:p.sourceObservedAt,
  sourceFinishedAt:p.sourceFinishedAt,providerReference:ref};
 need(p.providers?.length===2&&p.providers[1].sourceId===MY&&p.providers[1].status==='not_collected'
  &&same(fresh,c.freshProvider)&&p.paginationProof?.providers?.length===2
  &&same(p.paginationProof.providers,p.providers)&&p.responses.length===fresh.paginationProof?.requestCount,'provider_summary');
 const baseline=c.retainedBaseline,baselineSha=digest(baseline),collection=pin(KEYS[1],bytes[1]);
 const retained={sourceId:MY,status:'retained_previous',sourceCount:baseline.rowCount,rawRows:null,pageCount:null,paginationProof:null,
  sourceObservedAt:baseline.sourceObservedAt,snapshotUpdatedAt:baseline.snapshotUpdatedAt,baselineSha256:baselineSha};
 const source=georgiaProviderPreservingDescriptor({version:2,kind:'georgia-provider-preserving-source-v2',market:'georgia',
  sourceRoot:SOURCE,sourceIdentity:{...TARGET},collection,sourceCollectionSha:collection.sha256,
  sourceStartedAt:fresh.sourceStartedAt,sourceObservedAt:fresh.sourceObservedAt,sourceFinishedAt:fresh.sourceFinishedAt,
  sourceCount:fresh.sourceCount+baseline.rowCount,totalPageCount:fresh.pageCount,assemblyComplete:true,captureComplete:false,
  marketCoverageComplete:false,requiredSourceIds:[AUTO,MY],freshSourceIds:[AUTO],providerReferences:[ref],providers:[fresh,retained],
  retainedBaseline:baseline,paginationProof:{version:2,kind:'georgia-provider-preserving-proof-v2',
   freshProviderProofSha256:digest(fresh.paginationProof),retainedBaselineSha256:baselineSha,sourceCount:fresh.sourceCount+baseline.rowCount},
  publicationAuthority:false,withdrawalAuthority:false});
 return {metadataVerified:true,rawReplayVerified:false,sourceCollectionSha256:collection.sha256,
  sourceDescriptorSha256:digest(source),providerCollectionSha256:ref.collectionSha256,
  sourceObservedAt:source.sourceObservedAt,sourceStartedAt:source.sourceStartedAt,sourceFinishedAt:source.sourceFinishedAt,
  assembledAt:c.assembledAt,sourceCount:source.sourceCount,pageCount:source.totalPageCount,
  sourceCoverage:source.providers.map(row=>({sourceId:row.sourceId,status:row.status,sourceCount:row.sourceCount,
   sourceObservedAt:row.sourceObservedAt})),marketCoverageComplete:false,publicationAuthority:false};
}

export function checkpointReadFence(fetcher,{clock=Date.now}={}){
 const deadlineAt=clock()+180000,steps=[ORIGIN+BUCKET+'?acl=',ORIGIN+BUCKET+'?policy=',
  ...KEYS.flatMap(key=>[ORIGIN+PREFIX+key+'?acl=',ORIGIN+PREFIX+key])];
 let count=0,active=false,failed=false,bytes=0;
 return Object.freeze({deadlineAt,counts:()=>({gets:count,responseBytes:bytes}),async fetch(url,init){
  need(!failed&&!active&&url===steps[count]&&init?.method==='GET'&&init.body===undefined&&init.redirect==='error'
   &&clock()<deadlineAt&&!init.signal?.aborted,'read_scope');
  const index=count++;active=true;
  const signal=AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(Math.max(1,deadlineAt-clock()))]);
  try{
   const response=await fetcher(url,{...init,credentials:'omit',cache:'no-store',signal});
   need(!response.redirected&&(!response.url||response.url===url)&&[200,404].includes(response.status),'read_response');
   const limit=index<2||index%2===0?64*1024:16*1024**2,chunks=[];let size=0;
   for await(const chunk of response.body??[]){size+=chunk.byteLength;bytes+=chunk.byteLength;
    need(size<=limit&&!signal.aborted&&clock()<deadlineAt,'read_size');chunks.push(Buffer.from(chunk));}
   need(!signal.aborted&&clock()<deadlineAt,'read_deadline');
   return new Response(Buffer.concat(chunks,size),{status:response.status,headers:{etag:response.headers.get('etag')??''}});
  }catch{failed=true;throw Error('georgia_checkpoint_read_unavailable');}finally{active=false;}
 }});
}

export async function inspectCheckpoint({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const fence=checkpointReadFence(fetcher,{clock});
 const report={version:1,kind:'georgia-source-checkpoint-readonly-v1',target:{...TARGET},completed:false,
  metadataVerified:false,rawReplayVerified:false,scope:{maxGets:10,providerRequests:0,hostRequests:0,storageWrites:0,publicationAuthority:false}};
 try{
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  need((await storage.assertPrivateBucket())?.verified===true,'privacy');const values=[];report.missing=[];
  for(const [i,key]of KEYS.entries()){const found=await storage.read(key,{deadlineAt:fence.deadlineAt});
   if(!found.found)report.missing.push(LABELS[i]);values.push(found.data);}
  if(!report.missing.length)Object.assign(report,projectCheckpoint(values,{now:clock()}));
  report.completed=true;
 }catch(error){const code=Object.getOwnPropertyDescriptor(error??{},'message')?.value;
  report.errorCode=/^georgia_checkpoint_[a-z_]+$/.test(code??'')?code:'georgia_checkpoint_unavailable';}
 report.requests=fence.counts();return report;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'arguments');
  const invocation=verifyCheckpointInvocation();
  const report=process.argv[2]==='--verify'?{verified:true}:await inspectCheckpoint();
  need(same(invocation,verifyCheckpointInvocation()),'native_changed');
  process.stdout.write(JSON.stringify({...report,invocation})+'\n');
  if(!report.verified&&(!report.completed||!report.metadataVerified))process.exitCode=1;
 }catch{process.stdout.write(JSON.stringify({completed:false,errorCode:'georgia_checkpoint_unavailable'})+'\n');process.exitCode=1;}
}
