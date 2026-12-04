import {createHash} from 'node:crypto';

export const KOREA_LIVE_DIAGNOSTIC_LIMITS=Object.freeze({snapshotMs:750,messageChars:4096,pageErrors:8,domNodes:64,bytes:8192});
const phases=new Set(['initial','health','search_first','search_warm','search_page2','search_filter','browser_import','browser_launch',
  'context_create','detail_navigation','detail_url','detail_trigger','detail_price','detail_trigger_click','detail_panel',
  'report_button','report_response','report_identity','report_render','viewport_overflow','viewport_page_errors',
  'final_health','final_budget','report_binding']);
const codes=new Set(['binding','oracle_size','oracle','search','items','report_request','generation_headers','report_identity',
  'budget','origin','http','response_size','health','warm','pagination_coverage','pagination','priced_detail','filter','detail_url',
  'same_city_price','report_http','report_size','history_counts','report_render','overflow','page_error','report_binding']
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

/** Executed once in the failed page. No text, attributes, URLs or offer data
 * are returned, and each visibility scan stops after 64 matching elements. */
export function readKoreaLiveDomSnapshot(){
  const selectors={triggers:'[data-korea-report-trigger]',panels:'[data-paid-korea-report-panel]',
    historyButtons:'[data-korea-report-section="history"] > button',inspectionButtons:'[data-korea-report-section="inspection"] > button',
    cookieNotices:'.ac-cookie-notice'};
  const result={readyState:document.readyState,counts:{}};
  for(const [name,selector] of Object.entries(selectors)){
    const nodes=document.querySelectorAll(selector),limit=Math.min(nodes.length,64);let visible=0;
    for(let index=0;index<limit;index++){
      const node=nodes[index],style=getComputedStyle(node),box=node.getBoundingClientRect();
      if(style.display!=='none'&&style.visibility!=='hidden'&&style.visibility!=='collapse'&&box.width>0&&box.height>0)visible++;
    }
    result.counts[name]={total:limit,visible,truncated:nodes.length>limit};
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
  return {readyState:['loading','interactive','complete'].includes(state)?state:null,counts};
}

export function createKoreaLiveDiagnostics({now=Date.now}={}){
  let phase='initial',viewport=null,kind=null,pageErrorCount=0;
  const pageErrors=[],blocked=Object.fromEntries(blockKinds.map(name=>[name,0]));
  const navigation={status:null,originMatches:null,pathMatches:null,cityMatches:null,cutMatches:null};
  const setPhase=(next,width=viewport,section=null)=>{
    phase=phases.has(next)?next:'initial';viewport=[390,1440].includes(width)?width:null;
    kind=['history','inspection'].includes(section)?section:null;
    if(next==='detail_navigation')for(const key of Object.keys(navigation))navigation[key]=null;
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
    pageError(error){
      pageErrorCount=Math.min(1000000,pageErrorCount+1);
      if(pageErrors.length<KOREA_LIVE_DIAGNOSTIC_LIMITS.pageErrors)pageErrors.push({viewport,...koreaLiveErrorDiagnostic(error)});
    },
    async failure(error,{page,deadline}={}){
      const result={version:1,kind:'korea-local-browser-failure-v1',phase,viewport,reportKind:kind,
        error:koreaLiveErrorDiagnostic(error),navigation:{...navigation},blockedRequests:{...blocked},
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
