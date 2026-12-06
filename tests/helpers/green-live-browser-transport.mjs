// Test-only transport. Never return a redirect to the public origin to Chrome:
// browser routing does not provide a separate handler for every redirect hop.
const PUBLIC_ORIGIN='https://avtocena.com';
const REDIRECTS=new Set([301,302,303,307,308]);
const need=(value,code)=>{if(!value)throw Error('green_live_browser_transport_'+code);};
const detailId=pathname=>pathname.match(/^\/cars\/offer\/(green-\d+)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/)?.[1];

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
    const response=await route.fetch({url:current.href,maxRedirects:0,maxRetries:0,timeout:remaining});
    const status=response.status(),headers=response.headers();
    if(!REDIRECTS.has(status)){
      await route.fulfill({response,status,headers});return {status,redirects};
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
