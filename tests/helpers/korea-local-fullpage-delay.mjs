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

/** Pause actual requests, then continue each request exactly once. There is no
 * route.fulfill, response fixture, handler invocation, or DOM mutation. */
export function createKoreaFullpageScriptHold(paths,origin){
  let released=false,held=0,continued=0;
  const heldPaths=new Set(),gates=new Set(),active=new Set();
  return {
    async forward(route){
      const task=(async()=>{
        const request=route.request(),url=new URL(request.url());
        if(!released&&request.resourceType()==='script'&&url.origin===origin&&paths.has(url.pathname)){
          held++;heldPaths.add(url.pathname);
          await new Promise(resolve=>gates.add(resolve));
          continued++;
        }
        await route.continue();
      })();
      active.add(task);
      try{await task;}finally{active.delete(task);}
    },
    async release(){
      released=true;for(const resolve of gates)resolve();gates.clear();
      await Promise.allSettled([...active]);
    },
    snapshot(){return {heldScriptRequests:held,continuedScriptRequests:continued,
      bootstrapHeld:heldPaths.has('/_next/static/chunks/main-app.js')&&heldPaths.has('/_next/static/chunks/webpack.js')};},
  };
}

// A bounded observation after React readiness; this never invokes a handler.
export async function koreaFullpageTwoFrames(page){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
