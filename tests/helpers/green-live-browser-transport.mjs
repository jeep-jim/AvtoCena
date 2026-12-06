// Test-only transport. Never return a redirect to the public origin to Chrome:
// browser routing does not provide a separate handler for every redirect hop.
const PUBLIC_ORIGIN='https://avtocena.com';
const REDIRECTS=new Set([301,302,303,307,308]);
const need=(value,code)=>{if(!value)throw Error('green_live_browser_transport_'+code);};
const detailId=pathname=>pathname.match(/^\/cars\/offer\/(green-\d+)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/)?.[1];
const own=(value,key)=>Object.getOwnPropertyDescriptor(value||{},key)?.value;
const PHASES=new Set(['fetch','fulfill','guard','handler','drain','close']);
const CLASSES=new Set(['target_closed','timeout','aborted','connection_reset','connection_refused','refused','other']);
const ERROR_CODES=new Set(['loopback','request','deadline','redirect_limit','redirect_scope','redirect_location','redirect_origin',
  'redirect_identity','redirect_query','drain_budget','drain_timeout','operation_failed'].map(code=>'green_live_browser_transport_'+code));
export function greenBrowserTransportDiagnostic(error){
  const tagged=own(error,'greenBrowserTransport'),message=own(error,'message'),code=own(error,'code'),name=own(error,'name');
  const errorCode=ERROR_CODES.has(message)
    ?message:'green_live_browser_transport_operation_failed';
  if(tagged&&PHASES.has(tagged.phase)&&CLASSES.has(tagged.classification))return {errorCode,phase:tagged.phase,classification:tagged.classification};
  const classification=code==='ECONNRESET'?'connection_reset':code==='ECONNREFUSED'?'connection_refused'
    :name==='TimeoutError'||['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'].includes(code)?'timeout'
    :name==='AbortError'||code==='ABORT_ERR'?'aborted'
    :name==='TargetClosedError'||typeof message==='string'&&/Target page, context or browser has been closed|Target closed/.test(message)?'target_closed'
    :errorCode!=='green_live_browser_transport_operation_failed'?'refused':'other';
  return {errorCode,phase:errorCode==='green_live_browser_transport_operation_failed'?'handler':'guard',classification};
}
function transportError(cause,phase){
  if(ERROR_CODES.has(own(cause,'message')))return cause;
  const error=new Error('green_live_browser_transport_operation_failed',{cause});
  Object.defineProperty(error,'greenBrowserTransport',{value:{phase,classification:greenBrowserTransportDiagnostic(cause).classification}});
  return error;
}

/** Keep the HTTP route fence installed throughout shutdown. New routes are
 * aborted locally; every already-started handler settles before context close.
 * The first genuine handler failure survives both draining and later cleanup. */
export function createGreenBrowserRouteLifetime({timeoutMs=30000}={}){
  need(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=30000,'drain_budget');
  const pending=new Set();let closing=false,closed=false,closePromise,firstFailure=null,started=0,settled=0,blockedAfterClose=0,drainTimedOut=false;
  return {
    async run(route,handler){
      if(closing){blockedAfterClose++;await route.abort('blockedbyclient').catch(()=>{});return;}
      started++;
      const operation=(async()=>{try{return await handler();}catch(error){firstFailure??=transportError(error,'handler');throw firstFailure;}})();
      pending.add(operation);
      try{return await operation;}finally{pending.delete(operation);settled++;}
    },
    close(closeActual){
      if(closePromise)return closePromise;closing=true;
      closePromise=(async()=>{
        let timer,failure;
        try{
          await Promise.race([Promise.allSettled([...pending]),new Promise((_,reject)=>{timer=setTimeout(()=>{
            drainTimedOut=true;const error=new Error('green_live_browser_transport_drain_timeout');
            Object.defineProperty(error,'greenBrowserTransport',{value:{phase:'drain',classification:'timeout'}});reject(error);
          },timeoutMs);})]);
          failure=firstFailure;
        }catch(error){failure=firstFailure||error;firstFailure??=failure;}finally{clearTimeout(timer);}
        try{await closeActual();closed=true;}catch(error){failure??=transportError(error,'close');firstFailure??=failure;}
        if(failure)throw failure;
      })();return closePromise;
    },
    snapshot:()=>({started,settled,pending:pending.size,closing,closed,blockedAfterClose,drainTimedOut,
      firstFailure:firstFailure?greenBrowserTransportDiagnostic(firstFailure):null})
  };
}

export async function fulfillGreenLocalBrowserRoute({route,origin,clock=Date.now}){
  const local=new URL(origin),request=route.request(),initial=new URL(request.url());
  need(local.protocol==='http:'&&local.hostname==='127.0.0.1'&&local.origin===origin
    &&local.port&&Number(local.port)<=65535&&!local.username&&!local.password,'loopback');
  need(initial.origin===PUBLIC_ORIGIN&&!initial.username&&!initial.password&&!initial.hash
    &&['GET','HEAD'].includes(request.method()),'request');
  const id=detailId(initial.pathname),deadline=clock()+30000;
  let current=new URL(initial.pathname+initial.search,origin),redirects=0;
  while(true){
    const remaining=deadline-clock();need(Number.isFinite(remaining)&&remaining>0,'deadline');
    let response;try{response=await route.fetch({url:current.href,maxRedirects:0,maxRetries:0,timeout:remaining});}
    catch(error){throw transportError(error,'fetch');}
    const status=response.status(),headers=response.headers();
    if(!REDIRECTS.has(status)){
      try{await route.fulfill({response,status,headers});}catch(error){throw transportError(error,'fulfill');}
      return {status,redirects};
    }
    try{
      need(redirects<3,'redirect_limit');
      need(request.isNavigationRequest()&&id&&initial.pathname.length<=('/cars/offer/'+id).length+161,'redirect_scope');
      need(typeof headers.location==='string'&&headers.location.length>0,'redirect_location');
      const next=new URL(headers.location,current);
      need([origin,PUBLIC_ORIGIN].includes(next.origin)&&!next.username&&!next.password&&!next.hash,'redirect_origin');
      need(detailId(next.pathname)===id&&next.pathname.length<=('/cars/offer/'+id).length+161,'redirect_identity');
      need(next.search===initial.search&&next.searchParams.get('city')===initial.searchParams.get('city')
        &&next.searchParams.get('preparedCut')===initial.searchParams.get('preparedCut'),'redirect_query');
      current=new URL(next.pathname+next.search,origin);redirects++;
    }finally{await response.dispose();}
  }
}
