import assert from 'node:assert/strict';

const PUBLIC_ORIGIN='https://avtocena.com';

// Keep the observer's real URL, navigation, routing and DOM behavior. Chromium
// can bypass a route callback when following an HTTP redirect; the mandatory
// local CONNECT proxy therefore supplies the network boundary below routing.
export function controlledPlaywright(real,configuration){
 return {chromium:{async launch(options){
  const browser=await real.chromium.launch({...options,
   proxy:{server:configuration.proxyOrigin,bypass:'<-loopback>'},
   args:[...(options.args||[]),'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']}),newContext=browser.newContext.bind(browser);
  browser.newContext=async options=>{
   const context=await newContext({...options,ignoreHTTPSErrors:true}),register=context.route.bind(context),newPage=context.newPage.bind(context);
   await context.addCookies([{name:'avtocena_city',value:encodeURIComponent('Москва'),url:PUBLIC_ORIGIN}]);
   await context.addInitScript(()=>{
    if(globalThis.location?.origin==='https://avtocena.com'&&localStorage.getItem('avtocena_city')===null)
     localStorage.setItem('avtocena_city','Москва');
   });
   await register('**/*',route=>{configuration.stats.unhandledRequests++;return route.abort('blockedbyclient');});
   context.route=async(pattern,handler)=>register(pattern,async route=>{
    const request=route.request(),url=new URL(request.url()),type=request.resourceType();
    configuration.stats.browserRequests++;
    configuration.stats.requestTypes[type]=(configuration.stats.requestTypes[type]||0)+1;
    const forwarded=async()=>{
     if(url.origin!==PUBLIC_ORIGIN||!['GET','HEAD'].includes(request.method())){
      configuration.stats.networkViolations++;throw Error('fixture_browser_origin_or_method');
     }
     assert.match(configuration.proxyOrigin,/^http:\/\/127\.0\.0\.1:\d+$/,'fixture_loopback_proxy');
     configuration.stats.forwarded++;
     configuration.stats.forwardedTypes[type]=(configuration.stats.forwardedTypes[type]||0)+1;
     await route.continue();
    };
    const facade=new Proxy(route,{get(target,key){
     if(key==='continue')return forwarded;
     if(key==='abort')return async code=>{
      configuration.stats.denied++;
      if(url.pathname.startsWith('/_pressure/'))configuration.stats.pressureDenied++;
      if(['/fixture.js','/fixture.css','/app.css'].includes(url.pathname))configuration.stats.nativeDenied++;
      configuration.stats.deniedTypes[type]=(configuration.stats.deniedTypes[type]||0)+1;return route.abort(code);
     };
     const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
    }});
    try{await handler(facade);}catch{
     // Closing the expected-failure browser can cancel in-flight loopback reads.
     // Preserve the count; successful scenarios require zero transport failures.
     configuration.stats.transportFailures++;try{await route.abort('failed');}catch{}
    }
   });
   context.newPage=async()=>{
    const page=await newPage();page.on('pageerror',error=>configuration.pageErrors.push(String(error.message)));
    return page;
   };
   return context;
  };
  return browser;
 }}};
}
