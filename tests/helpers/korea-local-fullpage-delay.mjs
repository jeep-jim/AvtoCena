/** Discover real async Next scripts from the already verified SSR response.
 * Consume whole script elements so inline RSC payloads cannot add fake tags.
 * Ignore the cache-busting query; no script bytes or application code change. */
export function koreaFullpageAsyncScripts(html,origin){
  const paths=new Set();
  for(const match of String(html).matchAll(/<script\b([^>]*)>[\s\S]*?<\/script\s*>/gi)){
    const attributes=match[1];
    if(!/(?:^|\s)async(?:\s|=|$)/i.test(attributes))continue;
    const source=/(?:^|\s)src\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attributes);
    if(!source)continue;
    const url=new URL((source[1]??source[2]).replaceAll('&amp;','&'),origin);
    if(url.origin===origin&&url.pathname.startsWith('/_next/static/chunks/')&&url.pathname.endsWith('.js'))paths.add(url.pathname);
  }
  if(paths.size===0||paths.size>64)throw Error('korea_fullpage_async_scripts');
  return paths;
}

/** Every new wait shares the fixture's original deadline and its existing
 * 20-second action limit. Late completion/rejection is always observed. */
export async function koreaFullpageWithinDeadline(operation,{deadline,now=Date.now}={}){
  if(typeof operation!=='function'||!Number.isFinite(deadline)||typeof now!=='function')throw Error('korea_fullpage_deadline');
  const remaining=Math.min(20000,deadline-now());
  if(!(remaining>0))throw Error('korea_fullpage_deadline');
  let timer;
  try{
    return await Promise.race([Promise.resolve().then(operation),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('korea_fullpage_deadline')),remaining);
    })]);
  }finally{clearTimeout(timer);}
}

/** Pause actual requests, then continue each request exactly once. There is no
 * route.fulfill, response fixture, handler invocation, or DOM mutation. */
export function createKoreaFullpageScriptHold(paths,origin,{deadline,now=Date.now}={}){
  if(!Number.isFinite(deadline)||typeof now!=='function')throw Error('korea_fullpage_deadline');
  let released=false,cancelled=false,held=0,continued=0;
  const heldPaths=new Set(),gates=new Set(),active=new Set();
  return {
    async forward(route){
      const task=(async()=>{
        const request=route.request(),url=new URL(request.url());
        const delayed=!released&&request.resourceType()==='script'&&url.origin===origin&&paths.has(url.pathname);
        if(delayed){
          held++;heldPaths.add(url.pathname);
          await new Promise(resolve=>gates.add(resolve));
        }
        // Failure cleanup releases the gate without starting another request.
        if(cancelled||now()>=deadline){await route.abort('blockedbyclient').catch(()=>{});return;}
        if(delayed)continued++;
        await route.continue();
      })();
      active.add(task);
      try{await task;}finally{active.delete(task);}
    },
    async release({cancel=false}={}){
      if(cancel)cancelled=true;
      released=true;for(const resolve of gates)resolve();gates.clear();
      const settling=Promise.allSettled([...active]);
      await koreaFullpageWithinDeadline(()=>settling,{deadline,now});
    },
    snapshot(){return {heldScriptRequests:held,continuedScriptRequests:continued,
      bootstrapHeld:heldPaths.has('/_next/static/chunks/main-app.js')&&heldPaths.has('/_next/static/chunks/webpack.js')};},
  };
}

// A bounded observation after React readiness; this never invokes a handler.
export async function koreaFullpageTwoFrames(page,{deadline,now=Date.now}={}){
  await koreaFullpageWithinDeadline(()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))),{deadline,now});
}
