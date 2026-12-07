import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

export const TARGET_IDENTITY=Object.freeze({runId:'47732495393',attempt:'1',revision:'ec3482be5da9ad56c34739e313efa7a776393051'});
export const GENERATION_PREFIX='catalog/market-rebuild/v1/georgia/runs/47732495393/1/generation/';
export const MARKER='.github/market-runs/georgia-gallery-47732495393-readonly.json';
export const OPERATION='inspect-georgia-gallery-47732495393';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-gallery-47732495393.yml@refs/heads/main';
export const MAX_TOTAL_GETS=5,MAX_ELAPSED_MS=180000,EXPECTED_RECORDS=4;
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-failed-gallery-readonly-v1';
const BUCKET='/avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',PHYSICAL=BUCKET+'/'+PREFIX;
const PART_PREFIX=GENERATION_PREFIX+'files/GALLERY_SOURCE.ndjson/',PART_LIMIT=8*1024**2;
const QUEUE_SHA='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_probe_'+code);};
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).sort().join(',')===[...keys].sort().join(',');
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const safe=error=>/^(?:georgia_gallery_probe|parser_storage|parser_market_scope)_[a-z_]{2,90}$/.test(error?.message??'')
  ?error.message:'georgia_gallery_probe_unavailable';

export function verifyGeorgiaGalleryProbeInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
    &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

/** Reuse the existing REG ACL/list/read adapter. Its one list request uses
 * max-keys=1000; a continuation and every repeated request are denied before
 * transport. Exactly one expected gallery part may be selected for reading. */
export function createGeorgiaGalleryProbeGetFence(fetcher,{clock=Date.now}={}){
  need(typeof fetcher==='function'&&typeof clock==='function','fetcher');
  const deadline=clock()+MAX_ELAPSED_MS,seen=new Set(),statuses={};let selected=null,listed=false,responseBytes=0;
  const counts={bucketMetadataGets:0,listGets:0,objectAclGets:0,objectGets:0};
  const select=row=>{
    need(listed&&selected===null&&object(row)&&typeof row.key==='string'
      &&new RegExp('^'+PART_PREFIX.replaceAll('.','\\.')+'0-[a-f0-9]{64}$').test(row.key),'selection');
    selected=PHYSICAL+row.key;
  };
  return Object.freeze({select,
    async fetch(url,init){
      const target=new URL(url),query=[...target.searchParams],keys=query.map(([key])=>key);
      need(init?.method==='GET'&&init.body===undefined&&init.redirect==='error'&&target.origin==='https://s3.regru.cloud'
        &&!target.username&&!target.password&&!target.hash&&new Set(keys).size===keys.length,'readonly_request');
      let area,limit;
      if(target.pathname===BUCKET&&query.length===1&&['acl','policy'].includes(query[0][0])&&query[0][1]===''){
        area='bucketMetadataGets';limit=64*1024;
      }else if(target.pathname===BUCKET&&target.searchParams.get('list-type')==='2'){
        need(!listed&&selected===null&&query.length===4&&keys.every(key=>['list-type','max-keys','prefix','encoding-type'].includes(key))
          &&target.searchParams.get('max-keys')==='1000'&&target.searchParams.get('encoding-type')==='url'
          &&target.searchParams.get('prefix')===PREFIX+GENERATION_PREFIX,'readonly_request');
        listed=true;area='listGets';limit=2*1024**2;
      }else{
        need(selected!==null&&target.pathname===selected&&(query.length===0
          ||query.length===1&&query[0][0]==='acl'&&query[0][1]===''),'readonly_request');
        area=query.length?'objectAclGets':'objectGets';limit=query.length?64*1024:PART_LIMIT;
      }
      target.searchParams.sort();const identity=target.pathname+target.search;
      need(clock()<deadline&&seen.size<MAX_TOTAL_GETS&&!seen.has(identity),'request_budget');seen.add(identity);counts[area]++;
      const signal=AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(Math.max(1,deadline-clock()))]);
      const response=await fetcher(url,{...init,credentials:'omit',signal});
      need(Number.isInteger(response?.status)&&response.status>=100&&response.status<=599,'response');
      statuses[response.status]=(statuses[response.status]??0)+1;
      need(!response.redirected&&(!response.url||response.url===String(url))&&!(response.status>=300&&response.status<400),'redirect');
      const chunks=[];let bytes=0;
      for await(const chunk of response.body??[]){bytes+=chunk.byteLength;responseBytes+=chunk.byteLength;
        need(bytes<=limit&&clock()<deadline&&!signal.aborted,'response_bound');chunks.push(Buffer.from(chunk));}
      need(clock()<deadline&&!signal.aborted,'deadline');
      return new Response(Buffer.concat(chunks,bytes),{status:response.status,headers:response.headers});
    },
    counts:()=>({...counts,totalGets:seen.size,responseBytes,httpStatuses:{...statuses}}),
  });
}

function mediaType(value){
  need(typeof value==='string'&&value.length<=1024,'content_type');
  const media=value.split(';')[0].trim().toLowerCase();return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(media)?media:'unrecognized';
}
function responseProjection(record){
  need(exact(record.body,['bytes','sha256','base64'])&&natural(record.body.bytes)&&record.body.bytes<=4*1024**2
    &&/^[a-f0-9]{64}$/.test(record.body.sha256??'')&&typeof record.body.base64==='string','body');
  const raw=Buffer.from(record.body.base64,'base64');
  need(raw.length===record.body.bytes&&hash(raw)===record.body.sha256&&raw.toString('base64')===record.body.base64,'body_hash');
  need(Number.isInteger(record.httpStatus)&&record.httpStatus>=100&&record.httpStatus<=599,'http_status');
  const type=mediaType(record.contentType),text=raw.toString('latin1');
  const knownQueueResponse=record.httpStatus===503&&type==='text/html'&&raw.length===189&&hash(raw)===QUEUE_SHA;
  const challengeMarkers={cloudflareChallenge:/\/cdn-cgi\/challenge-platform\//i.test(text),
    challengeTitle:/<title\b[^>]*>\s*(?:just a moment|attention required|access denied|security (?:check|verification)|verify (?:you are|you're) human)[^<]*<\/title>/i.test(text)};
  const classification=knownQueueResponse?'known_queue_full':Object.values(challengeMarkers).some(Boolean)?'challenge_markup'
    :[401,403].includes(record.httpStatus)?'http_access_refused':record.httpStatus===429?'http_rate_limited'
      :[404,410].includes(record.httpStatus)?'http_unavailable':record.httpStatus===200?'http_success_unclassified':'http_other';
  return {httpStatus:record.httpStatus,mediaType:type,bodyBytes:raw.length,bodySha256:hash(raw),knownQueueResponse,challengeMarkers,classification};
}

export function projectGeorgiaFailedGalleryPart(encoded,expectedSha256){
  need(Buffer.isBuffer(encoded)&&encoded.length>0&&encoded.length<=PART_LIMIT&&hash(encoded)===expectedSha256,'encoded_hash');
  const encoding=encoded[0]===0x1f&&encoded[1]===0x8b?'gzip':'identity';
  let raw;try{raw=encoding==='gzip'?gunzipSync(encoded,{maxOutputLength:PART_LIMIT}):encoded;}catch{throw Error('georgia_gallery_probe_gzip');}
  need(raw.length>0&&raw.length<=PART_LIMIT,'raw_bound');let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw);}catch{throw Error('georgia_gallery_probe_utf8');}
  need(text.endsWith('\n'),'journal_truncated');const lines=text.slice(0,-1).split('\n');need(lines.length===EXPECTED_RECORDS,'record_count');
  const records=[],seen=new Set();let requests=0;
  for(const [index,line] of lines.entries()){
    let record;try{record=JSON.parse(line);}catch{throw Error('georgia_gallery_probe_record_json');}
    const common=['version','sourceOfferId','offerId','sourceUrl','observedAt'];
    need(object(record)&&record.version===1&&/^[1-9]\d{4,31}$/.test(record.sourceOfferId??'')
      &&record.offerId===hash('autopapa_georgia_open:'+record.sourceOfferId).slice(0,24)&&!seen.has(record.offerId)&&iso(record.observedAt),'record_identity');
    seen.add(record.offerId);let url;try{url=new URL(record.sourceUrl);}catch{throw Error('georgia_gallery_probe_record_url');}
    const match=/^\/en\/usd\/[^/]+\/[^/]+\/([1-9]\d{4,31})\/?$/.exec(url.pathname);
    need(url.protocol==='https:'&&url.hostname==='autopapa.ge'&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash
      &&url.href===record.sourceUrl&&match?.[1]===record.sourceOfferId,'record_url');
    // This failed native run dispatched exactly four requests and retained one
    // part. A retry chain or a different census is not this observation.
    need(record.attempts===undefined,'unexpected_attempts');requests++;
    if(record.errorCode!==undefined){
      need(exact(record,[...common,'errorCode'])&&record.errorCode==='gallery_transport_failed','transport_record');
      records.push({sequence:index+1,httpStatus:null,mediaType:null,bodyBytes:null,bodySha256:null,
        knownQueueResponse:false,challengeMarkers:null,classification:'transport_unverified'});continue;
    }
    need(exact(record,[...common,'responseUrl','httpStatus','contentType','body'])&&record.responseUrl===record.sourceUrl,'response_record');
    records.push({sequence:index+1,...responseProjection(record)});
  }
  need(requests===4,'request_count');
  return {encoded:{bytes:encoded.length,sha256:hash(encoded),encoding},raw:{bytes:raw.length,sha256:hash(raw)},records};
}

export async function inspectGeorgiaFailedGallery({environment=process.env,fetcher=fetch,clock=Date.now}={}){
  const started=clock(),report={version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},completed:false,
    privateBucketVerified:false,listingComplete:false,partVerified:false,scope:{maximumTotalGets:MAX_TOTAL_GETS,
      maximumElapsedMs:MAX_ELAPSED_MS,listMaxKeys:1000,maximumListPages:1,expectedGalleryParts:1,expectedRecords:4,
      writes:0,sourceRequests:0,hostRequests:0,stateReads:0,controlReads:0,fullSourceReplay:false,
      sourceCompleteness:false,marketCoverageComplete:false,publicationAuthority:false}};
  let fence,phase='configuration';
  try{
    fence=createGeorgiaGalleryProbeGetFence(fetcher,{clock});
    const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
    phase='bucket_privacy';need((await storage.assertPrivateBucket())?.verified===true,'privacy');report.privateBucketVerified=true;
    phase='gallery_listing';const rows=await storage.list(GENERATION_PREFIX);report.listingComplete=true;
    need(rows.length===1,'inventory');const selected=rows[0];
    need(selected.key.startsWith(PART_PREFIX)&&/^0-[a-f0-9]{64}$/.test(selected.key.slice(PART_PREFIX.length))
      &&Number.isSafeInteger(selected.size)&&selected.size>0&&selected.size<=PART_LIMIT,'inventory');
    fence.select(selected);phase='saved_gallery_part';const saved=await storage.read(selected.key);
    need(saved.found===true&&saved.etag===selected.etag&&saved.data.length===selected.size,'part_readback');
    report.part=projectGeorgiaFailedGalleryPart(saved.data,selected.key.slice(-64));
    report.partVerified=true;report.completed=true;
  }catch(error){report.failure={phase,errorCode:safe(error)};}
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=fence?.counts()??null;return report;
}

export async function georgiaGalleryProbeMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  try{
    need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');verifyGeorgiaGalleryProbeInvocation({root,environment});
    if(argv[0]==='--verify'){output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},verified:true});return 0;}
    const report=await inspectGeorgiaFailedGallery({environment,fetcher});output(report);return report.completed?0:1;
  }catch{output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},completed:false,errorCode:'georgia_gallery_probe_unavailable'});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await georgiaGalleryProbeMain();
