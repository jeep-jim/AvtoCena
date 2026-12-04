import {autoApiChe168Client,autoApiPage} from '../lib/auto-api-che168-client.mjs';
import {KOREA_SOURCE_SCOPE,KOREA_SOURCE_SCOPE_SHA256,requireKoreaSource as need} from './korea-contract.mjs';

const WINDOW=4;

/** Four bounded page slots, including completed responses. K1 still consumes
 * and commits every raw page sequentially; no speculative result is a receipt.
 * Call close() in the collector's finally block, including a budget pause.
 * The first requested page anchors a resumed capture unless startPage is set. */
export function createKoreaPrefetchedPaidSourceAdapter({apiKey,fetchImpl,sleep,assertEnabled,
  deadlineAt,requestDelayMs=200,startPage}={}) {
  need(typeof fetchImpl==='function'&&typeof assertEnabled==='function'
    &&(sleep===undefined||typeof sleep==='function'),'transport_capabilities');
  const deadline=Date.parse(deadlineAt);
  need(Number.isFinite(deadline),'deadline');
  need(Number.isSafeInteger(requestDelayMs)&&requestDelayMs>=200&&requestDelayMs<=60000,'request_delay');
  need(startPage===undefined||Number.isSafeInteger(startPage)&&startPage>0,'prefetch_start_page');
  const abort=new AbortController(),pages=new Map();
  let expected=startPage,consumerBusy=false,stopped=false,stopReason,draining;
  let lane=Promise.resolve(),lastStart=-Infinity,cooldownUntil=0;
  let actualRequests=0,activePages=0,peakActivePages=0,peakBufferedPages=0;
  function stop(reason=Error('korea_source_prefetch_closed')) {
    if(!stopped){stopped=true;stopReason=reason;abort.abort(reason);}
    return stopReason;
  }
  function running() {
    if(stopped)throw stopReason;
    if(Date.now()>=deadline)throw stop(Error('auto_api_time_budget'));
  }
  async function wait(ms) {
    running();
    // A speculative page that cannot start within the remaining budget must
    // not cancel an earlier page which can still complete before that budget.
    if(Date.now()+ms>=deadline)throw Error('auto_api_time_budget');
    if(ms<=0)return;
    await new Promise((resolve,reject)=>{
      let timer;
      const cleanup=()=>{clearTimeout(timer);abort.signal.removeEventListener('abort',cancel);};
      const finish=()=>{cleanup();resolve();},fail=error=>{cleanup();reject(error);};
      const cancel=()=>fail(stopReason);
      abort.signal.addEventListener('abort',cancel,{once:true});
      // An injected test sleep is still observed after cancellation, so a late
      // rejection cannot become an unhandled speculative promise.
      if(sleep)Promise.resolve().then(()=>sleep(ms)).then(finish,fail);
      else timer=setTimeout(finish,ms);
    });
    running();
  }
  async function retrySleep(ms) {
    running();
    // The old client's full Retry-After/backoff applies to every new start,
    // including other pages, rather than creating a burst around a refusal.
    cooldownUntil=Math.max(cooldownUntil,Date.now()+ms);
    await wait(ms);
  }
  async function admittedFetch(input,options) {
    const previous=lane;let release;
    lane=new Promise(resolve=>{release=resolve;});
    await previous;
    let response;
    try {
      running();
      for(;;){
        for(;;){
          const delay=Math.max(lastStart+requestDelayMs,cooldownUntil)-Date.now();
          if(delay<=0)break;
          await wait(delay);
        }
        // Serial admission, not serial responses: each actual attempt observes
        // fresh authority immediately before its HTTP start, including retries.
        try{need(await assertEnabled()===true,'disabled');}
        catch(error){throw stop(error);}
        running();
        // A retry may establish a cooldown during this lease read. Wait and
        // observe authority again; never reuse it across the pacing delay.
        if(Date.now()>=Math.max(lastStart+requestDelayMs,cooldownUntil))break;
      }
      const startedAt=Date.now();
      if(startedAt>=deadline)throw stop(Error('auto_api_time_budget'));
      // The existing client's timeout was created before this admission lane.
      // Start the same <=30s HTTP/body bound here, still clamped to its deadline.
      const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(Math.min(30000,deadline-startedAt))]);
      lastStart=startedAt;actualRequests++;
      response=fetchImpl(input,{...options,signal});
    } finally {release();}
    const result=await response;
    if(result.status===429||result.status>=500){
      // Observe the shared embargo even when the old client cannot fit its
      // retry inside the deadline and therefore never calls retrySleep().
      const header=result.headers.get('retry-after');
      const seconds=header&&/^\d+(?:\.\d+)?$/.test(header)?Number(header):NaN;
      const retryAfter=Number.isFinite(seconds)?seconds*1000:header?Date.parse(header)-Date.now():0;
      cooldownUntil=Math.max(cooldownUntil,Date.now()+Math.max(result.status===429?30000:1000,
        Number.isFinite(retryAfter)?retryAfter:0));
    }
    return result;
  }
  const transport=autoApiChe168Client({platform:'encar',apiKey,fetchImpl:admittedFetch,
    sleep:retrySleep,deadline,requestDelayMs:0});
  const continues=(payload,page)=>{
    try{return autoApiPage(payload,page).next===page+1&&Number.isSafeInteger(page+1);}
    catch{return false;}
  };
  function fill(page) {
    running();
    for(let offset=0;offset<WINDOW;offset++){
      const next=page+offset;
      if(!Number.isSafeInteger(next))break;
      if(pages.has(next))continue;
      need(pages.size<WINDOW,'prefetch_window');
      const job={outcome:null,done:null};
      pages.set(next,job);activePages++;
      peakActivePages=Math.max(peakActivePages,activePages);
      peakBufferedPages=Math.max(peakBufferedPages,pages.size);
      // Both branches settle into a value at creation time. A future 404 or
      // malformed page is relevant only if the sequential consumer reaches it.
      job.done=transport('offers',{page:next,year_from:KOREA_SOURCE_SCOPE.year_from,for_sale:1})
        .then(value=>({ok:true,value}),error=>({ok:false,error}))
        .then(outcome=>{job.outcome=outcome;activePages--;return outcome;});
    }
  }
  async function close(reason) {
    stop(reason);
    draining??=Promise.all([...pages.values()].map(job=>job.done)).then(()=>{pages.clear();});
    await draining;
  }
  async function request(descriptor) {
    if(consumerBusy){const error=stop(Error('korea_source_prefetch_concurrent_consumer'));await close();throw error;}
    consumerBusy=true;
    try{
      running();
      need(descriptor?.platform==='encar'&&descriptor.endpoint==='offers'
        &&descriptor.scopeSha256===KOREA_SOURCE_SCOPE_SHA256&&descriptor.deadlineAt===deadlineAt
        &&Object.keys(descriptor.params??{}).sort().join(',')==='for_sale,page,year_from'
        &&Number.isSafeInteger(descriptor.params.page)&&descriptor.params.page>0
        &&descriptor.params.year_from===KOREA_SOURCE_SCOPE.year_from&&descriptor.params.for_sale===1,'request_scope');
      const page=descriptor.params.page;
      expected??=page;need(page===expected,'prefetch_sequence');
      const ready=pages.get(page)?.outcome;
      // Do not start another page if this consumed result is already terminal
      // or failed. Otherwise refill only after K1 asks for its next page.
      if(!ready||ready.ok&&continues(ready.value,page))fill(page);
      const result=await pages.get(page).done;
      running();
      if(!result.ok)throw result.error;
      pages.delete(page);
      if(continues(result.value,page))expected=page+1;
      else {
        // Preserve the exact raw payload. K1 retains its original complete and
        // invalid-page/next-page decisions when this response is consumed.
        await close();
      }
      return result.value;
    }catch(error){await close(error);throw stopReason;}
    finally{consumerBusy=false;}
  }
  return Object.freeze({request,close,stats:()=>Object.freeze({actualRequests,activePages,
    bufferedPages:pages.size,peakActivePages,peakBufferedPages,stopped})});
}
