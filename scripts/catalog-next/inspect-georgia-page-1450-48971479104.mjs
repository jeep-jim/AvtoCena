import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parseAutoPapaSavedPage,autoPapaSourceUrl} from './georgia-autopapa-html.mjs';
import {TARGET,PROVIDER,KEYS,ROOT_KEY,SCOPE,HEADERS} from './inspect-georgia-tail-48971479104.mjs';

// The adjacent receipt hashes and length came from the sealed read-only
// result of run 49011443002. Only this exact recorded document can be read.
export const RECEIPT_SHA='177ed25a0363da45860ca12f9369640a8b0d84835d59d16bd47239f36d9508c7';
export const PREVIOUS_SHA='b3466b96b2cbc7f6a4a9514fc3f9b456431eeff99575067544a755850f1269bd';
export const RECEIPT_KEY=KEYS[1],RAW_KEY=ROOT_KEY+'raw/autopapa-list/1450.bin',RAW_BYTES=178186;
export const MARKER='.github/market-runs/georgia-page-1450-48971479104-readonly.json';
export const OPERATION='inspect-georgia-page-1450-48971479104';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-page-1450-48971479104.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-saved-page-structure-readonly-v1';
const ORIGIN='https://s3.regru.cloud',BUCKET='/avtocena-staging-8120751',PHYSICAL=BUCKET+'/migration-staging/full-20261011/';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_page_'+code);};
const transportCodes=new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
 'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const LIMIT=64*1024;
export function verifyPageInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}


export function receiptBodyPin(bytes){
 need(bytes instanceof Uint8Array&&bytes.length<=LIMIT&&hash(bytes)===RECEIPT_SHA,'receipt_hash');
 const row=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 need(row.version===2&&row.kind==='georgia-provider-source-response-v2'&&row.market==='georgia'&&row.sourceId===PROVIDER
  &&Object.entries(TARGET).every(([key,value])=>row.identity?.[key]===value)&&row.scopeSha256===SCOPE
  &&row.sequence===1450&&row.sourcePageNumber===1450&&row.attemptNumber===1&&row.previousReceiptSha256===PREVIOUS_SHA
  &&row.request?.method==='GET'&&row.request.url===autoPapaSourceUrl(1450)&&row.request.headersSha256===HEADERS
  &&row.response?.httpStatus===200&&row.response.contentType==='text/html'&&row.response.redirected===false
  &&row.failure==='georgia_autopapa_html_challenge'&&row.analysis===null&&row.retry?.allowed===false
  &&row.retry.reason==='unrecognized_success_body'&&row.raw?.key===RAW_KEY&&row.raw.bytes===RAW_BYTES
  &&typeof row.raw.sha256==='string'&&/^[a-f0-9]{64}$/.test(row.raw.sha256),'receipt_binding');
 return row.raw.sha256;
}

// Static, non-executing observations. The original parser must refuse the
// original bytes. This observer cannot accept, modify or publish a listing.
const tokens=[['waitMessage','just a moment'],['challengeReference','cf-chl'],
 ['captchaReference','captcha'],['accessDenied','access denied']];
const isVoid=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const attrs=tag=>{
 const fields=Object.create(null);
 for(const m of tag.matchAll(/\s([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/g)){
  const key=m[1].toLowerCase();
  if(['class','href','rel','type','aria-current'].includes(key))fields[key]=(m[2]??m[3]??m[4]).replace(/&amp;/gi,'&');
 }
 return fields;
};
export function observeRefusedPage(bytes){
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=RAW_BYTES,'body_limit');
 let refused=false;
 try{parseAutoPapaSavedPage(bytes,autoPapaSourceUrl(1450));}
 catch(error){refused=error?.message==='georgia_autopapa_html_challenge';}
 need(refused,'original_refusal');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const hits=Object.fromEntries(tokens.map(([key])=>[key,{prefixCount:0,documentCount:0,prefixLocations:new Set()}]));
 const captchaUse={standalone:0,embeddedInWord:0};
 const structure={articleElements:0,articlesWithDetailLink:0,pagerElements:0,currentPage1450:false,exactNextPage1451:false,
  forms:0,frames:0,hasTitle:false,hasBody:false,referenceInForm:false,referenceInFrame:false};
 const stack=[];
 const within=tag=>stack.some(node=>node.name===tag);
 const note=(part,start,place,tag='')=>{
  for(const [key,value] of tokens){
   const match=hits[key];
   for(const m of part.matchAll(new RegExp(value,'gi'))){
    match.documentCount++;
    if(start+m.index+value.length<=8000){
     match.prefixCount++;match.prefixLocations.add(place);
     if(key==='captchaReference'){
      const adjacent=(part[m.index-1]??'')+(part[m.index+value.length]??'');
      captchaUse[/[a-z0-9_]/i.test(adjacent)?'embeddedInWord':'standalone']++;
     }
    }
    if(tag==='form'||within('form'))structure.referenceInForm=true;
    if(tag==='iframe'||within('iframe'))structure.referenceInFrame=true;
   }
  }
 };
 let pos=0;
 while(pos<text.length){
  const top=stack.at(-1);
  if((top?.name==='script'||top?.name==='style'||top?.name==='title')&&!text.startsWith('</',pos)){
   const closing=new RegExp('</'+top.name+'\\s*>','ig');closing.lastIndex=pos;
   const stop=closing.exec(text)?.index??text.length;
   note(text.slice(pos,stop),pos,top.region);pos=stop;continue;
  }
  if(text.startsWith('<!--',pos)){
   const close=text.indexOf('-->',pos+4),end=close<0?text.length:close+3;
   note(text.slice(pos,end),pos,'comment');pos=end;continue;
  }
  if(text[pos]!=='<'){
   const next=text.indexOf('<',pos),end=next<0?text.length:next,part=text.slice(pos,end);
   if(stack.some(node=>node.pager)&&stack.some(node=>node.active)&&part.trim()==='1450')structure.currentPage1450=true;
   note(part,pos,within('article')?'articleText':within('head')?'headText':'otherText');
   pos=end;continue;
  }
  let end=pos+1,quote='';
  for(;end<text.length;end++){
   const ch=text[end];
   if(quote){if(ch===quote)quote='';}
   else if(ch==='"'||ch==="'")quote=ch;
   else if(ch==='>'){end++;break;}
  }
  const tag=text.slice(pos,end),m=/^<(\/?)([a-z][a-z0-9:-]*)\b/i.exec(tag);
  if(!m){note(tag,pos,'otherMarkup');pos=end;continue;}
  const name=m[2].toLowerCase();
  if(m[1]){
   const i=stack.findLastIndex(node=>node.name===name);
   if(i>=0)stack.length=i;
   pos=end;continue;
  }
  const a=attrs(tag),classes=(a.class??'').split(/\s+/),pager=classes.includes('pager');
  const active=classes.includes('active')||a['aria-current']==='page';
  const location=name==='meta'?'metadata':name==='script'?'scriptTag':name==='style'||name==='link'?'resourceTag':
   name==='form'||name==='iframe'||name==='input'?'interactiveTag':name==='article'||within('article')?'articleTag':
   within('head')?'headTag':'otherTag';
  note(tag,pos,location,name);
  if(name==='title')structure.hasTitle=true;
  if(name==='body')structure.hasBody=true;
  if(name==='form')structure.forms++;
  if(name==='iframe')structure.frames++;
  if(name==='article')structure.articleElements++;
  if(pager)structure.pagerElements++;
  if(name==='a'||name==='link'){
   const article=stack.findLast(node=>node.name==='article');
   if(article&&!article.bound&&/^(?:https:\/\/autopapa\.ge)?\/en\/usd\/[^/?#]+\/[^/?#]+\/[1-9]\d{4,}\/?$/.test(a.href??'')){
    article.bound=true;structure.articlesWithDetailLink++;
   }
   if((a.rel??'').toLowerCase().split(/\s+/).includes('next')&&a.href){
    try{if(new URL(a.href,autoPapaSourceUrl(1450)).href===autoPapaSourceUrl(1451))structure.exactNextPage1451=true;}catch{}
   }
  }
  if(!isVoid.has(name)&&!(/\/\s*>$/.test(tag))){
   need(stack.length<256,'structure_limit');
   const region=name==='title'?'titleText':name==='style'?'styleText':name==='script'&&a.type?.toLowerCase()==='application/ld+json'
    ?'structuredData':'scriptText';
   stack.push({name,pager,active,region});
  }
  pos=end;
 }
 for(const [key,value] of tokens){
  const count=part=>[...part.matchAll(new RegExp(value,'gi'))].length;
  need(hits[key].prefixCount===count(text.slice(0,8000))&&hits[key].documentCount===count(text),'token_coverage');
  hits[key].prefixLocations=[...hits[key].prefixLocations].sort();
 }
 return {originalRefusalConfirmed:true,markers:hits,prefixCaptchaUse:captchaUse,structure};
}

export function createPageFence(fetcher,{clock=Date.now}={}){
 const deadlineAt=clock()+180000;
 const steps=[
  {url:ORIGIN+BUCKET+'?acl=',area:'bucketAcl',limit:64*1024},
  {url:ORIGIN+BUCKET+'?policy=',area:'bucketPolicy',limit:64*1024},
  {url:ORIGIN+PHYSICAL+RECEIPT_KEY+'?acl=',area:'receiptAcl',limit:64*1024},
  {url:ORIGIN+PHYSICAL+RECEIPT_KEY,area:'receiptBody',limit:LIMIT},
  {url:ORIGIN+PHYSICAL+RAW_KEY+'?acl=',area:'rawAcl',limit:64*1024},
  {url:ORIGIN+PHYSICAL+RAW_KEY,area:'rawBody',limit:RAW_BYTES},
 ];
 let authorized=false,receiptVerified=false,position=0,active=false,fatal=false,responseBytes=0,lastFailure=null;
 const counts={bucketAcl:0,bucketPolicy:0,receiptAcl:0,receiptBody:0,rawAcl:0,rawBody:0},statuses={};
 function stop(code,area='scope',response){
  fatal=true;lastFailure??={area,reason:code,...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
  throw Error('georgia_page_read_unavailable');
 }
 const abortable=(promise,signal)=>new Promise((resolve,reject)=>{
  const abort=()=>reject(Error('georgia_page_deadline'));
  if(signal.aborted){Promise.resolve(promise).catch(()=>{});abort();return;}
  signal.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
 });
 async function readBounded(response,limit,signal){
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))stop('response_size','response',response);
  if(!response.body)return Buffer.alloc(0);
  const reader=response.body.getReader(),chunks=[];let size=0,done=false;
  try{
   for(;;){
    const part=await abortable(reader.read(),signal);if(part.done){done=true;break;}
    need(part.value instanceof Uint8Array,'response_chunk');size+=part.value.byteLength;responseBytes+=part.value.byteLength;
    if(size>limit)stop('response_size','response',response);
    if(signal.aborted||clock()>=deadlineAt)stop('deadline','response',response);
    chunks.push(Buffer.from(part.value));
   }
   return Buffer.concat(chunks,size);
  }finally{if(!done)try{void reader.cancel().catch(()=>{});}catch{}reader.releaseLock();}
 }
 return Object.freeze({deadlineAt,
  authorizeSavedBody(bytes){
   if(fatal||active||position!==4||!receiptVerified||authorized)stop('receipt_boundary');
   try{const pin=receiptBodyPin(bytes);authorized=true;return pin;}catch(error){fatal=true;throw error;}
  },
  async fetch(url,init){
   const step=steps[position];
   if(fatal||active||!step||typeof url!=='string'||url!==step.url||init?.method!=='GET'
    ||position>=4&&!authorized||init.body!==undefined||init.redirect!=='error')stop('request_scope');
   if(clock()>=deadlineAt||init.signal?.aborted)stop('deadline',step.area);
   active=true;position++;counts[step.area]++;
   const signal=AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(Math.max(1,deadlineAt-clock()))]);
   let response;
   try{
    response=await abortable(fetcher(url,{...init,credentials:'omit',cache:'no-store',signal}),signal);
    if(!Number.isInteger(response?.status)||response.status<100||response.status>599)stop('response',step.area);
    statuses[String(response.status)]=(statuses[String(response.status)]??0)+1;
    if(response.redirected||response.url&&response.url!==url||response.status>=300&&response.status<400)stop('redirect',step.area,response);
    if(response.status!==200&&!(step.area==='bucketPolicy'&&response.status===404))stop('http',step.area,response);
    const body=await readBounded(response,step.limit,signal);
    if(signal.aborted||clock()>=deadlineAt)stop('deadline',step.area,response);
    if(step.area==='receiptBody'){receiptBodyPin(body);receiptVerified=true;}
    const etag=response.headers.get('etag');return new Response(body,{status:response.status,headers:etag===null?{}:{etag}});
   }catch(error){
    fatal=true;const code=error?.cause?.code??error?.code;
    lastFailure??={area:step.area,reason:signal.aborted?'deadline':'transport',
     transportCode:signal.aborted?'TIMEOUT':transportCodes.has(code)?code:'UNCLASSIFIED',
     ...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
    try{if(!response?.bodyUsed)void response?.body?.cancel().catch(()=>{});}catch{}
    throw Error('georgia_page_read_unavailable');
   }finally{active=false;}
  },
  counts:()=>({totalGets:Object.values(counts).reduce((sum,value)=>sum+value,0),byObject:{...counts},responseBytes,
   httpStatuses:{...statuses},lastFailure:lastFailure?{...lastFailure}:null}),
 });
}



export async function inspectPage({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const fence=createPageFence(fetcher,{clock});
 const report={version:1,kind:KIND,target:{...TARGET},page:1450,receiptSha256:RECEIPT_SHA,completed:false,phase:'privacy',result:null,
  scope:{maxGets:6,readOnly:true,providerRequests:0,hostRequests:0,storageWrites:0,publicationAuthority:false}};
 try{
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  need((await storage.assertPrivateBucket())?.verified===true,'privacy');
  report.phase='receipt';
  const row=await storage.read(RECEIPT_KEY,{deadlineAt:fence.deadlineAt});need(row.found===true,'missing');
  const bodyPin=fence.authorizeSavedBody(row.data);
  report.phase='saved_body';
  const raw=await storage.read(RAW_KEY,{deadlineAt:fence.deadlineAt});
  need(raw.found===true&&raw.data.length===RAW_BYTES&&hash(raw.data)===bodyPin,'body_pin');
  report.phase='static_observation';
  report.result={savedBodyVerified:true,...observeRefusedPage(raw.data)};
  report.completed=true;report.phase='complete';
 }catch{report.errorCode='georgia_page_unavailable';}
 report.requests=fence.counts();return report;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'arguments');
  const invocation=verifyPageInvocation();
  const report=process.argv[2]==='--verify'?{verified:true}:await inspectPage();
  need(JSON.stringify(invocation)===JSON.stringify(verifyPageInvocation()),'native_changed');
  process.stdout.write(JSON.stringify({...report,invocation})+'\n');
  if(!report.verified&&!report.completed)process.exitCode=1;
 }catch{process.stdout.write(JSON.stringify({kind:KIND,completed:false,errorCode:'georgia_page_unavailable'})+'\n');process.exitCode=1;}
}
