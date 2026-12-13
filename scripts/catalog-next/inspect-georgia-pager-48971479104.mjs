import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parseAutoPapaSavedPage,autoPapaSourceUrl,AUTOPAPA_FIRST_URL} from './georgia-autopapa-html.mjs';
import {TARGET,KEYS,ROOT_KEY,projectTail,CYCLE_KEYS,CYCLE_RAW,cycleBodyPins} from './inspect-georgia-tail-48971479104.mjs';
import {RECEIPT_SHA,PREVIOUS_SHA,RAW_KEY,RAW_BYTES,receiptBodyPin,observeRefusedPage} from './inspect-georgia-page-1450-48971479104.mjs';

// Read only the same adjacent receipts already verified by run 49011443002
// and the two corresponding saved bodies. No URL from the HTML is requested.
export const PREVIOUS_KEY=ROOT_KEY+'raw/autopapa-list/1449.bin';
export const MARKER='.github/market-runs/georgia-pager-48971479104-readonly.json';
export const OPERATION='inspect-georgia-pager-48971479104';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-pager-48971479104.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-saved-pager-readonly-v1';
const ORIGIN='https://s3.regru.cloud',BUCKET='/avtocena-staging-8120751',PHYSICAL=BUCKET+'/migration-staging/full-20261011/';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_pager_'+code);};
const transportCodes=new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
 'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const LIMIT=64*1024,PREVIOUS_LIMIT=2*1024*1024;
export function verifyPagerInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}



export function recordedPins(first,last){
 need(first instanceof Uint8Array&&last instanceof Uint8Array&&hash(first)===PREVIOUS_SHA&&hash(last)===RECEIPT_SHA,'receipt_hash');
 const prior=JSON.parse(first),tail=projectTail(first,last);
 need(tail.precedingRows===8&&tail.precedingNextPage===1450&&tail.highestLinkedPage===1457&&tail.failedPage===1450
  &&tail.adjacentHashVerified&&prior.raw?.bytes>0&&prior.raw.bytes<=PREVIOUS_LIMIT&&prior.raw.key===PREVIOUS_KEY,'recorded_boundary');
 return [{key:PREVIOUS_KEY,bytes:prior.raw.bytes,sha256:prior.raw.sha256},{key:RAW_KEY,bytes:RAW_BYTES,sha256:receiptBodyPin(last)}];
}

// Read-only navigation observation using the page-link, entity and tree
// grammar of georgia-autopapa-html.mjs. It cannot return parsed vehicle rows.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unique=values=>[...new Set(values)];
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
function entities(value) {return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});}
const plain=value=>entities(value.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
function attrs(value) {const result=Object.create(null),duplicate=new Set();
  for(const match of value.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/g)) {
    const key=match[1].toLowerCase();if(Object.hasOwn(result,key))duplicate.add(key);else result[key]=entities(match[2]??match[3]??match[4]);
  }for(const key of duplicate)delete result[key];return result;
}
function tree(html) {const root={tag:'root',start:0,content:0,end:html.length,attrs:{},parent:null},nodes=[],stack=[root];
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9:-]*)\b([^>]*)>/gi)) {
    const tag=match[1].toLowerCase();if(match[0][1]==='/') {const index=stack.findLastIndex(node=>node.tag===tag);
      if(index>=1)for(const node of stack.splice(index))node.end=match.index;continue;}
    const node={tag,start:match.index,content:match.index+match[0].length,end:html.length,attrs:attrs(match[2]),parent:stack.at(-1)};
    nodes.push(node);need(nodes.length<=500000&&stack.length<=256,'complexity');
    if(VOID.has(tag)||/\/\s*>$/.test(match[0]))node.end=node.content;else stack.push(node);
  }return nodes;
}
function url(value,base=AUTOPAPA_FIRST_URL) {
  if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))return null;
  try {const u=new URL(value,base);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password?u:null;}catch{return null;}
}
function detail(value) {const u=url(value);if(!u||u.hostname!=='autopapa.ge'||u.search||u.hash)return null;
  const match=/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/.exec(u.pathname);
  return match?{id:match[1],url:u.href}:null;
}
function pageLink(value) {
  const u=url(value),base=new URL(AUTOPAPA_FIRST_URL);if(!u||u.origin!==base.origin||u.pathname!==base.pathname||u.hash)return null;
  const token=u.searchParams.get('page');if(!/^[1-9]\d*$/.test(token??'')||u.searchParams.getAll('page').length!==1)return null;
  const page=Number(token);if(!Number.isSafeInteger(page))return null;
  const query=v=>[...v.searchParams].filter(([key])=>key!=='page').sort(([a,av],[b,bv])=>a.localeCompare(b)||av.localeCompare(bv));
  return {page,scopePreserved:same(query(u),query(base)),url:autoPapaSourceUrl(page)};
}

const words=value=>String(value??'').toLowerCase().split(/\s+/);
function references(markup){
 const resources=new Set(),prefixResources=new Set();
 for(const m of markup.matchAll(/<script\b([^>]*)>/gi)){
  const address=attrs(m[1]).src;
  if(!address||!/captcha/i.test(address))continue;
  const target=url(address);if(!target)continue;
  const family=target.origin+target.pathname;
  resources.add(family);if(m.index<8000)prefixResources.add(family);
 }
 return {resources,prefixResources};
}
function navigation(bytes,number){
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const markup=raw.replace(/<!--[\s\S]*?-->/g,'');
 const html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),nodes=tree(html);
 const pagers=nodes.filter(node=>words(node.attrs.class).includes('pager'));
 const pages=new Set(),active=new Set(),next=new Set(),last=new Set(),ids=new Set();
 let ignoredPlaceholders=0,invalidNavigation=0,disabledNext=false,hasNextControl=false,nonPagerHigher=false;
 for(const node of nodes){
  const a=node.attrs,classes=words(a.class),rel=words(a.rel);
  const inside=pagers.some(p=>node.start>=p.content&&node.end<=p.end);
  const isCurrent=classes.includes('active')||a['aria-current']==='page';
  if(inside&&isCurrent){
   const token=plain(html.slice(node.content,node.end));
   if(/^[1-9]\d*$/.test(token)&&Number.isSafeInteger(Number(token)))active.add(Number(token));
  }
  if(inside&&(classes.includes('next')||rel.includes('next')||/^next(?: page)?$/i.test(a['aria-label']??''))){
   hasNextControl=true;
   if(classes.includes('disabled')||a['aria-disabled']==='true')disabledNext=true;
  }
  if(!['a','link'].includes(node.tag)||!a.href)continue;
  if(node.tag==='a'){const offer=detail(a.href);if(offer)ids.add(offer.id);}
  const page=pageLink(a.href);
  if(!inside&&!rel.includes('next')&&!rel.includes('last')){
   if(page?.scopePreserved&&page.page>number)nonPagerHigher=true;
   continue;
  }
  if(!page){
   const placeholder=['#','javascript:void(0)','javascript:void(0);','javascript:;'].includes(a.href);
   const text=plain(html.slice(node.content,node.end));
   let disabled=a['aria-disabled']==='true',current=isCurrent;
   for(let parent=node;parent;parent=parent.parent){
    const cls=words(parent.attrs.class);disabled||=cls.includes('disabled');current||=cls.includes('active');
    if(cls.includes('pager'))break;
   }
   if(inside&&placeholder&&(disabled||/^(?:\.\.\.|…)$/.test(text)||current&&text===String(number))){
    ignoredPlaceholders++;if(disabled&&(rel.includes('next')||classes.includes('next')))disabledNext=true;continue;
   }
  }
  if(!page?.scopePreserved||page.page>100000){invalidNavigation++;continue;}
  if(inside||rel.includes('next'))pages.add(page.page);
  if(rel.includes('next'))next.add(page.page);
  if(rel.includes('last'))last.add(page.page);
 }
 const sorted=[...pages].sort((a,b)=>a-b),higher=sorted.filter(n=>n>number);
 const currentBound=active.size===1&&active.has(number),nextOnly=next.size===1&&next.has(number+1);
 const terminalShape=pagers.length===1&&currentBound&&!invalidNavigation&&!next.size&&sorted.length>0&&!higher.length;
 // Only fixed flags and page numbers from exact same-query pagination are
 // admitted. Arbitrary titles, labels, resource names and URLs stay private.
 const body=plain(html.replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi,'')).toLowerCase();
 const labels={
  explicitNoResults:/\b(?:no (?:matching )?(?:results|cars|vehicles|listings|ads|offers|advertisements)(?: (?:were )?found)?|nothing (?:was )?found|no matches|no records|no items|could not find|no data)\b|ничего не найдено|нет (?:результатов|объявлений)|არ მოიძებნა|ვერ მოიძებნა/i.test(body),
  zeroResults:/\b(?:0 (?:results|listings|ads|cars|vehicles|offers)|(?:results|listings|ads|cars|vehicles|offers)\s*[:(]\s*0\b)/i.test(body),
  explicitEnd:/\b(?:end of (?:results|listings)|no more (?:results|listings|offers|ads)|last page)\b/i.test(body),
  emptyContainer:nodes.some(n=>/^(?:empty|no[-_]?(?:result[s]?|cars|offers|items|listings|data)|(?:results?|listings?)[-_]empty)$/i.test(n.attrs.id??'')
    ||words(n.attrs.class).some(k=>/^(?:empty|no[-_]?(?:result[s]?|cars|offers|items|listings|data)|(?:results?|listings?)[-_]empty)$/i.test(k))),
  interruption:/\b(?:access denied|service unavailable|temporarily unavailable|just a moment|too many requests|verify (?:you|that)|security check|not a robot|are you (?:a )?human)\b/i.test(body),
 };
 return {refs:references(markup),summary:{page:number,pagers:pagers.length,currentBound,articles:nodes.filter(n=>n.tag==='article').length,
  canonicalDetails:ids.size,linkedCount:pages.size,highestLink:sorted.at(-1)??null,immediatePrevious:pages.has(number-1),
  higherCount:higher.length,higherLinks:higher.filter(x=>x<=number+15),immediateHigher:pages.has(number+1),nonPagerHigher,
  relNextCount:next.size,onlyNextIsSuccessor:nextOnly,relLastCount:last.size,relLastHigher:[...last].some(n=>n>number),
  hasNextControl,disabledNext,ignoredPlaceholders,invalidNavigation,terminalShape,labels}};
}

export function compareSavedNavigation(previous,current){
 need(previous instanceof Uint8Array&&current instanceof Uint8Array&&previous.length<=PREVIOUS_LIMIT&&current.length<=RAW_BYTES,'size');
 const verified=parseAutoPapaSavedPage(previous,autoPapaSourceUrl(1449)),blocked=observeRefusedPage(current);
 need(verified.items.length===8&&verified.pagination.nextPage===1450&&verified.pagination.linkedPages.includes(1457)
  &&blocked.originalRefusalConfirmed,'recorded_expectations');
 const a=navigation(previous,1449),b=navigation(current,1450);
 return {preceding:a.summary,refused:b.summary,originalRefusalConfirmed:true,
  sharedScriptResource:[...b.refs.prefixResources].some(value=>a.refs.resources.has(value)),
  sharedScriptInBothPrefixes:[...b.refs.prefixResources].some(value=>a.refs.prefixResources.has(value)),
  advertisedPagesOutstanding:a.summary.highestLink>1450,completenessProven:false};
}

// Return only fixed counters, same-query pager observations and booleans.
export function compareCycleNavigation(previous,current){
 need([previous,current].every(bytes=>bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=PREVIOUS_LIMIT),'size');
 const a=navigation(previous,1450),b=navigation(current,1451);
 const text=new TextDecoder('utf-8',{fatal:true}).decode(current),prefix=text.slice(0,8000);
 const hits=[...prefix.matchAll(/just a moment|cf-chl|captcha|access denied/gi)];
 const html=text.replace(/<!--[\s\S]*?-->/g,'').replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,'');
 const nodes=tree(html);
 const embedded=hits.filter(m=>/^captcha$/i.test(m[0])&&/[a-z0-9_]/i.test((prefix[m.index-1]??'')+(prefix[m.index+7]??'')));
 const inShared=embedded.filter(marker=>[...text.matchAll(/<script\b([^>]*)>/gi)].some(m=>{
  const field=/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/i.exec(m[0]);if(!field)return false;
  const original=field[1]??field[2]??field[3],start=m.index+field.index+field[0].lastIndexOf(original);
  if(start>marker.index||marker.index+7>start+original.length||attrs(m[1]).src!==entities(original))return false;
  const u=url(entities(original));return u&&a.refs.resources.has(u.origin+u.pathname);
 }));
 return {preceding:a.summary,refused:b.summary,prefixMarkers:hits.length,embeddedLibraryMarkers:embedded.length,
  sharedLibraryMarkers:inShared.length,hasBody:nodes.some(n=>n.tag==='body'),hasTitle:nodes.some(n=>n.tag==='title'),
  visibleInterruption:/just a moment|cf-chl|captcha|access denied|service unavailable|temporarily unavailable|too many requests|verify (?:you|that)|security check|not a robot|are you (?:a )?human|request blocked|forbidden/i.test(plain(html)),
  interactiveInterruption:nodes.some(n=>n.tag==='iframe'||['input','form','textarea'].includes(n.tag)
   &&Object.values(n.attrs).some(value=>/captcha|cf-chl|challenge-platform/i.test(value))),
  completenessProven:false,publicationAuthority:false};
}

export function createPagerFence(fetcher,{clock=Date.now}={}){
 return pagerFence(fetcher,clock,false);
}
export function createCyclePagerFence(fetcher,{clock=Date.now}={}){
 return pagerFence(fetcher,clock,true);
}
function pagerFence(fetcher,clock,cycle){
 const pair=cycle?CYCLE_KEYS:KEYS,bodies=cycle?CYCLE_RAW:[PREVIOUS_KEY,RAW_KEY],observed=[];
 const deadlineAt=clock()+180000;
 const steps=[
  {url:ORIGIN+BUCKET+'?acl=',area:'bucketAcl',limit:64*1024},
  {url:ORIGIN+BUCKET+'?policy=',area:'bucketPolicy',limit:64*1024},
  ...pair.flatMap((key,i)=>[{url:ORIGIN+PHYSICAL+key+'?acl=',area:'receiptAcl',limit:LIMIT},
   {url:ORIGIN+PHYSICAL+key,area:'receiptBody',limit:LIMIT,pin:[PREVIOUS_SHA,RECEIPT_SHA][i]}]),
  ...bodies.flatMap((key,i)=>[{url:ORIGIN+PHYSICAL+key+'?acl=',area:'rawAcl',limit:LIMIT},
   {url:ORIGIN+PHYSICAL+key,area:'rawBody',limit:cycle?PREVIOUS_LIMIT:[PREVIOUS_LIMIT,RAW_BYTES][i],index:i}]),
 ];
 let pins=null,verified=0,position=0,active=false,fatal=false,responseBytes=0,lastFailure=null;
 const counts={bucketAcl:0,bucketPolicy:0,receiptAcl:0,receiptBody:0,rawAcl:0,rawBody:0},statuses={};
 function stop(code,area='scope',response){
  fatal=true;lastFailure??={area,reason:code,...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
  throw Error('georgia_pager_read_unavailable');
 }
 const abortable=(promise,signal)=>new Promise((resolve,reject)=>{
  const abort=()=>reject(Error('georgia_pager_deadline'));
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
  authorizePair(first,last){
   if(fatal||active||position!==6||verified!==2||pins)stop('receipt_boundary');
   try{
    need(hash(first)===observed[0]&&hash(last)===observed[1],'response_binding');
    pins=cycle?cycleBodyPins(first,last):recordedPins(first,last);
   }catch(error){fatal=true;throw error;}
  },
  async fetch(url,init){
   const step=steps[position];
   if(fatal||active||!step||typeof url!=='string'||url!==step.url||init?.method!=='GET'
    ||position>=6&&!pins||init.body!==undefined||init.redirect!=='error')stop('request_scope');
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
    if(step.area==='receiptBody'){
     const digest=hash(body);if(!cycle)need(digest===step.pin,'receipt_hash');
     observed.push(digest);verified++;
    }
    if(step.area==='rawBody'){
     const pin=pins[step.index];need(body.length===pin.bytes&&hash(body)===pin.sha256,'raw_hash');
    }
    const etag=response.headers.get('etag');return new Response(body,{status:response.status,headers:etag===null?{}:{etag}});
   }catch(error){
    fatal=true;const code=error?.cause?.code??error?.code;
    lastFailure??={area:step.area,reason:signal.aborted?'deadline':'transport',
     transportCode:signal.aborted?'TIMEOUT':transportCodes.has(code)?code:'UNCLASSIFIED',
     ...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
    try{if(!response?.bodyUsed)void response?.body?.cancel().catch(()=>{});}catch{}
    throw Error('georgia_pager_read_unavailable');
   }finally{active=false;}
  },
  counts:()=>({totalGets:Object.values(counts).reduce((sum,value)=>sum+value,0),byObject:{...counts},responseBytes,
   httpStatuses:{...statuses},lastFailure:lastFailure?{...lastFailure}:null}),
 });
}



export async function inspectPager({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const fence=createPagerFence(fetcher,{clock});
 const report={version:1,kind:KIND,target:{...TARGET},completed:false,phase:'privacy',result:null,
  scope:{maxGets:10,readOnly:true,providerRequests:0,hostRequests:0,storageWrites:0,publicationAuthority:false}};
 try{
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  need((await storage.assertPrivateBucket())?.verified===true,'privacy');
  const read=async key=>{
   const row=await storage.read(key,{deadlineAt:fence.deadlineAt});need(row.found===true,'missing');return row.data;
  };
  report.phase='adjacent_receipts';
  const first=await read(KEYS[0]),last=await read(KEYS[1]);
  fence.authorizePair(first,last);
  const bodies=[];
  for(const pin of recordedPins(first,last)){
   report.phase=bodies.length===0?'preceding_document':'refused_document';
   const bytes=await read(pin.key);need(bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'body_pin');bodies.push(bytes);
  }
  report.phase='static_observation';report.result=compareSavedNavigation(...bodies);report.completed=true;report.phase='complete';
 }catch{report.errorCode='georgia_pager_unavailable';}
 report.requests=fence.counts();return report;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'arguments');
  const invocation=verifyPagerInvocation();
  const report=process.argv[2]==='--verify'?{verified:true}:await inspectPager();
  need(JSON.stringify(invocation)===JSON.stringify(verifyPagerInvocation()),'native_changed');
  process.stdout.write(JSON.stringify({...report,invocation})+'\n');
  if(!report.verified&&!report.completed)process.exitCode=1;
 }catch{process.stdout.write(JSON.stringify({kind:KIND,completed:false,errorCode:'georgia_pager_unavailable'})+'\n');process.exitCode=1;}
}
