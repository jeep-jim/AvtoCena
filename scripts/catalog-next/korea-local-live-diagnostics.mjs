import {createHash} from 'node:crypto';

export const KOREA_LIVE_DIAGNOSTIC_LIMITS=Object.freeze({snapshotMs:750,messageChars:4096,pageErrors:8,domNodes:64,bytes:8192});
const phases=new Set(['initial','health','search_first','search_warm','search_page2','search_filter','browser_import','browser_launch',
  'context_create','detail_navigation','detail_url','detail_trigger','detail_price','detail_trigger_ready','detail_trigger_click','detail_panel',
  'report_button','report_response','report_identity','report_render','viewport_overflow','viewport_page_errors',
  'final_health','final_budget','report_binding']);
const codes=new Set(['binding','oracle_size','oracle','search','items','report_request','generation_headers','report_identity',
  'budget','origin','http','response_size','health','warm','pagination_coverage','pagination','priced_detail','filter','detail_url',
  'same_city_price','trigger_readiness','report_http','report_size','history_counts','report_render','overflow','page_error','report_binding']
  .map(code=>'korea_local_live_'+code));
const blockKinds=['external','method','image','api','other_market_search','budget'];
const own=(value,key)=>{try{const field=Object.getOwnPropertyDescriptor(value,key);return field&&Object.hasOwn(field,'value')?field.value:undefined;}catch{return undefined;}};
const bool=value=>typeof value==='boolean'?value:null;
const count=(value,maximum=1000000)=>Number.isSafeInteger(value)&&value>=0?Math.min(value,maximum):null;
const hash=value=>createHash('sha256').update(value).digest('hex');

/** The exact runtime redirects an offer ID to the same ID plus one normalized
 * title slug. This is an observation only; it never changes the URL gate. */
export function koreaLiveDetailPathMatches(pathname,expectedBase){
  if(typeof pathname!=='string'||typeof expectedBase!=='string'||!/^\/cars\/offer\/[a-f0-9]{24}$/.test(expectedBase))return false;
  if(pathname===expectedBase)return true;
  if(!pathname.startsWith(expectedBase+'/'))return false;
  const slug=pathname.slice(expectedBase.length+1);
  return slug.length>0&&slug.length<=160&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

/** Only fixed categories and a bounded digest leave the observer. Never
 * coerce an exception or read its stack, URL, arbitrary fields or getters. */
export function koreaLiveErrorDiagnostic(error){
  const message=own(error,'message'),name=own(error,'name');
  const readable=typeof message==='string',bounded=readable?message.slice(0,KOREA_LIVE_DIAGNOSTIC_LIMITS.messageChars):'';
  const code=readable&&message.length<=100&&codes.has(message)?message:null;
  const react=/^Minified React error #([1-9][0-9]{0,4});(?: |$)/.exec(bounded);
  const category=name==='TimeoutError'?'timeout':/strict mode violation/i.test(bounded)?'selector_not_unique'
    :react?'react_minified':code?'assertion':readable?'error':'unavailable';
  return {category,code,messageSha256:readable?hash(bounded):null,
    messageTruncated:readable&&message.length>KOREA_LIVE_DIAGNOSTIC_LIMITS.messageChars,
    ...(react?{reactCode:Number(react[1])}:{})};
}

/** The pinned React18 package and Next15 App Router's bundled ReactDOM both
 * dispatch onClick from this own props slot. A DOM onclick can be React's noop.
 * Observe ownership only: never call a handler or return any props/record data. */
export function koreaLiveReportTriggerReady(node){
  try{
    if(!node?.isConnected||node.tagName!=='BUTTON'||node.disabled||!node.hasAttribute('data-korea-report-trigger'))return false;
    const keys=Object.getOwnPropertyNames(node).filter(key=>key.startsWith('__reactProps$'));
    if(keys.length!==1)return false;
    const props=Object.getOwnPropertyDescriptor(node,keys[0])?.value;
    return !!props&&typeof props==='object'
      &&Object.getOwnPropertyDescriptor(props,'type')?.value==='button'
      &&Object.getOwnPropertyDescriptor(props,'data-korea-report-trigger')?.value===true
      &&typeof Object.getOwnPropertyDescriptor(props,'onClick')?.value==='function'
      &&!Object.getOwnPropertyDescriptor(props,'disabled')?.value;
  }catch{return false;}
}

/** Executed once in the failed page. No text, attributes, URLs or offer data
 * are returned, and each visibility scan stops after 64 matching elements.
 * Only the unique visible trigger contributes fixed readiness/expanded flags. */
export function readKoreaLiveDomSnapshot(){
  const selectors={triggers:'[data-korea-report-trigger]',panels:'[data-paid-korea-report-panel]',
    historyButtons:'[data-korea-report-section="history"] > button',inspectionButtons:'[data-korea-report-section="inspection"] > button',
    cookieNotices:'.ac-cookie-notice'};
  const result={readyState:document.readyState,counts:{},trigger:{handlerReady:null,expanded:null,
    wrapperPresent:null,wrapperVisible:null,loadingStatusVisible:null}};
  let selectedTrigger=null;
  for(const [name,selector] of Object.entries(selectors)){
    const nodes=document.querySelectorAll(selector),limit=Math.min(nodes.length,64);let visible=0;
    for(let index=0;index<limit;index++){
      const node=nodes[index],style=getComputedStyle(node),box=node.getBoundingClientRect();
      if(style.display!=='none'&&style.visibility!=='hidden'&&style.visibility!=='collapse'&&box.width>0&&box.height>0){
        visible++;if(name==='triggers')selectedTrigger=node;
      }
    }
    result.counts[name]={total:limit,visible,truncated:nodes.length>limit};
  }
  if(result.counts.triggers.visible===1&&!result.counts.triggers.truncated){
    // Kept self-contained because Playwright serializes this one DOM snapshot.
    // Match the readiness predicate without exporting keys, props or handlers.
    try{
      const node=selectedTrigger,expanded=node.getAttribute('aria-expanded');
      result.trigger.expanded=expanded==='true'?true:expanded==='false'?false:null;
      const controls=node.getAttribute('aria-controls'),wrapper=typeof controls==='string'&&controls?document.getElementById(controls):null;
      const shown=element=>{
        if(!element)return false;
        const style=getComputedStyle(element),box=element.getBoundingClientRect();
        return style.display!=='none'&&style.visibility!=='hidden'&&style.visibility!=='collapse'&&box.width>0&&box.height>0;
      };
      result.trigger.wrapperPresent=!!wrapper;result.trigger.wrapperVisible=shown(wrapper);
      // The pinned Disclosure's Suspense fallback is a direct status child.
      // Never inspect its text or report section contents.
      result.trigger.loadingStatusVisible=shown(wrapper?.querySelector(':scope > [role="status"]'));
      const keys=Object.getOwnPropertyNames(node).filter(key=>key.startsWith('__reactProps$'));
      const props=keys.length===1?Object.getOwnPropertyDescriptor(node,keys[0])?.value:undefined;
      result.trigger.handlerReady=!!(node.isConnected&&node.tagName==='BUTTON'&&!node.disabled
        &&node.hasAttribute('data-korea-report-trigger')&&props&&typeof props==='object'
        &&Object.getOwnPropertyDescriptor(props,'type')?.value==='button'
        &&Object.getOwnPropertyDescriptor(props,'data-korea-report-trigger')?.value===true
        &&typeof Object.getOwnPropertyDescriptor(props,'onClick')?.value==='function'
        &&!Object.getOwnPropertyDescriptor(props,'disabled')?.value);
    }catch{/* Unknown readiness remains unknown; no page fields are exported. */}
  }
  return result;
}

function checkedSnapshot(value){
  const state=own(value,'readyState'),input=own(value,'counts'),counts={};
  for(const name of ['triggers','panels','historyButtons','inspectionButtons','cookieNotices']){
    const row=own(input,name);
    counts[name]={total:count(own(row,'total'),KOREA_LIVE_DIAGNOSTIC_LIMITS.domNodes),
      visible:count(own(row,'visible'),KOREA_LIVE_DIAGNOSTIC_LIMITS.domNodes),truncated:bool(own(row,'truncated'))};
  }
  const trigger=own(value,'trigger');
  return {readyState:['loading','interactive','complete'].includes(state)?state:null,counts,
    trigger:Object.fromEntries(['handlerReady','expanded','wrapperPresent','wrapperVisible','loadingStatusVisible']
      .map(key=>[key,bool(own(trigger,key))]))};
}

export function createKoreaLiveDiagnostics({now=Date.now}={}){
  let phase='initial',viewport=null,kind=null,pageErrorCount=0;
  const pageErrors=[],blocked=Object.fromEntries(blockKinds.map(name=>[name,0]));
  const scriptResponses={'2xx':0,'3xx':0,'4xx':0,'5xx':0};let scriptFailed=0;
  const navigation={status:null,originMatches:null,pathMatches:null,cityMatches:null,cutMatches:null};
  const setPhase=(next,width=viewport,section=null)=>{
    phase=phases.has(next)?next:'initial';viewport=[390,1440].includes(width)?width:null;
    kind=['history','inspection'].includes(section)?section:null;
    if(next==='detail_navigation')for(const key of Object.keys(navigation))navigation[key]=null;
    if(next==='context_create'){for(const key of Object.keys(scriptResponses))scriptResponses[key]=0;scriptFailed=0;}
  };
  return {
    phase:setPhase,
    navigation(value){
      const status=own(value,'status');
      if(Number.isSafeInteger(status)&&status>=100&&status<=599)navigation.status=status;
      for(const key of ['originMatches','pathMatches','cityMatches','cutMatches']){
        const valueOf=bool(own(value,key));if(valueOf!==null)navigation[key]=valueOf;
      }
    },
    blocked(name){if(blockKinds.includes(name))blocked[name]=Math.min(1000000,blocked[name]+1);},
    scriptResponse(status){
      if(Number.isSafeInteger(status)&&status>=200&&status<=599){const key=Math.floor(status/100)+'xx';
        scriptResponses[key]=Math.min(1000000,scriptResponses[key]+1);}
    },
    scriptFailed(){scriptFailed=Math.min(1000000,scriptFailed+1);},
    pageError(error){
      pageErrorCount=Math.min(1000000,pageErrorCount+1);
      if(pageErrors.length<KOREA_LIVE_DIAGNOSTIC_LIMITS.pageErrors)pageErrors.push({viewport,...koreaLiveErrorDiagnostic(error)});
    },
    async failure(error,{page,deadline}={}){
      const result={version:1,kind:'korea-local-browser-failure-v1',phase,viewport,reportKind:kind,
        error:koreaLiveErrorDiagnostic(error),navigation:{...navigation},blockedRequests:{...blocked},
        scriptRequests:{scope:'current_viewport',responseStatuses:{...scriptResponses},failed:scriptFailed},
        pageErrors:{count:pageErrorCount,omitted:Math.max(0,pageErrorCount-pageErrors.length),samples:[...pageErrors]},
        snapshot:{status:'unavailable',reason:'no_page'}};
      const remaining=Number.isFinite(deadline)?Math.max(0,deadline-now()):0;
      const budget=Math.min(KOREA_LIVE_DIAGNOSTIC_LIMITS.snapshotMs,remaining);
      if(page&&typeof page.evaluate==='function'&&budget>0){
        let timer;
        try{
          // This single DOM read never grants more time or another request to
          // acceptance. The caller retains the original observer deadline.
          const observed=Promise.resolve().then(()=>page.evaluate(readKoreaLiveDomSnapshot))
            .then(value=>({status:'captured',...checkedSnapshot(value)}))
            .catch(failure=>({status:'failed',error:koreaLiveErrorDiagnostic(failure)}));
          result.snapshot=await Promise.race([observed,new Promise(resolve=>{timer=setTimeout(()=>resolve({status:'timed_out'}),budget);})]);
        }finally{clearTimeout(timer);}
      }else if(page)result.snapshot={status:'omitted',reason:'deadline'};
      // The public schema is fixed and normally below 4 KiB. Keep an explicit
      // final ceiling without leaking rejected fields or masking the failure.
      if(Buffer.byteLength(JSON.stringify(result))>KOREA_LIVE_DIAGNOSTIC_LIMITS.bytes){
        result.pageErrors.samples=[];result.pageErrors.omitted=result.pageErrors.count;
        result.snapshot={status:'omitted',reason:'size_limit'};
      }
      return result;
    },
  };
}
