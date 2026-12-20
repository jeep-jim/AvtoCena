/** The sealed presentation preparer supplies the exact census and historical
 * quote binding. This outer boundary separately fences transport scope, live
 * controller authority, attempt counts and the current-FX capability.
 * It has no imports from either native entry or the preparer. */
export function createGeorgiaPresentationRequest({request,unchanged,assertAuthority,report,sourceCount,
 errorPrefix='georgia_cycle_native_'}){
 if(!['georgia_cycle_native_','georgia_preparation_native_'].includes(errorPrefix))
  throw Error('georgia_presentation_request_configuration');
 const need=(value,code)=>{if(!value)throw Error(errorPrefix+code);};
 need([request,unchanged,assertAuthority].every(fn=>typeof fn==='function')&&Number.isSafeInteger(sourceCount)&&sourceCount>=0
  &&report?.galleryRequests===0&&report?.historicalFxRequests===0,'presentation_request_configuration');
 const attempts=new Map();
 return async(url,options)=>{
  let target;try{target=new URL(url);}catch{need(false,'presentation_request_url');}
  need(typeof url==='string'&&target.href===url&&target.protocol==='https:'&&!target.username&&!target.password&&!target.port&&!target.hash
   &&options?.method==='GET'&&options.body===undefined&&options.redirect==='error'&&options.credentials==='omit','presentation_request_scope');
  const headers=new Headers(options.headers);
  need(!['authorization','cookie','proxy-authorization'].some(key=>headers.has(key)),'presentation_request_credentials');
  const gallery=target.hostname==='autopapa.ge'&&!target.search&&/^\/en\/usd\/[^/]+\/[^/]+\/[1-9]\d{4,31}\/?$/.test(target.pathname);
  const query=[...target.searchParams],date=query[0]?.[1],parts=/^(\d\d)\/(\d\d)\/(\d{4})$/.exec(date??'');
  const isoDate=parts?parts[3]+'-'+parts[2]+'-'+parts[1]:null;
  const historical=target.hostname==='www.cbr.ru'&&target.pathname==='/scripts/XML_daily.asp'&&query.length===1&&query[0][0]==='date_req'
   &&isoDate&&Number.isFinite(Date.parse(isoDate))&&new Date(isoDate).toISOString().slice(0,10)===isoDate
   &&url==='https://www.cbr.ru/scripts/XML_daily.asp?date_req='+encodeURIComponent(date);
  need(gallery||historical,'presentation_request_scope');
  await unchanged();await assertAuthority();options.signal?.throwIfAborted();
  // Recheck and reserve immediately before transport, including concurrent
  // calls: failed HTTP attempts count, rejected authority does not.
  if(gallery){
   const count=attempts.get(url)??0;
   need(count<5&&report.galleryRequests<sourceCount*5&&(attempts.has(url)||attempts.size<sourceCount),'presentation_gallery_budget');
   attempts.set(url,count+1);report.galleryRequests++;
  }else{need(report.historicalFxRequests===0,'presentation_historical_budget');report.historicalFxRequests++;}
  // Aggregate only, without supplier URLs, response text or credentials.
  const countOutcome=key=>{
   const counts=report.galleryHttp??={ok:0,unauthorized:0,forbidden:0,rateLimited:0,gone:0,other:0,transport:0};
   counts[key]++;
  };
  if(!gallery)return request(url,options);
  let response;
  try{response=await request(url,options);}
  catch(error){countOutcome('transport');throw error;}
  const status=response?.status;
  countOutcome(status===200?'ok':status===401?'unauthorized':status===403?'forbidden':
   status===429?'rateLimited':status===404||status===410?'gone':'other');
  return response;
 };
}
