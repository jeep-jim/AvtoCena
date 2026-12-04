import {autoApiChe168Client} from '../lib/auto-api-che168-client.mjs';
import {KOREA_SOURCE_SCOPE,KOREA_SOURCE_SCOPE_SHA256,requireKoreaSource as need} from './korea-contract.mjs';
export {createKoreaPrefetchedPaidSourceAdapter} from './korea-source-prefetch.mjs';

/** Fixed paid Encar transport. The existing client's bounded GET/retry policy
 * remains intact; every actual attempt rechecks the owner's Korea switches. */
export function createKoreaPaidSourceAdapter({apiKey,fetchImpl,sleep,assertEnabled,deadlineAt,requestDelayMs=200}) {
  need(typeof fetchImpl==='function'&&typeof assertEnabled==='function','transport_capabilities');
  const deadline=Date.parse(deadlineAt);need(Number.isFinite(deadline),'deadline');
  const request=autoApiChe168Client({platform:'encar',apiKey,sleep,deadline,requestDelayMs,
    fetchImpl:async(input,options)=>{
      need(await assertEnabled()===true,'disabled');
      return fetchImpl(input,options);
    }});
  return async descriptor=>{
    need(descriptor?.platform==='encar'&&descriptor.endpoint==='offers'
      &&descriptor.scopeSha256===KOREA_SOURCE_SCOPE_SHA256&&descriptor.deadlineAt===deadlineAt
      &&Object.keys(descriptor.params??{}).sort().join(',')==='for_sale,page,year_from'
      &&Number.isSafeInteger(descriptor.params.page)&&descriptor.params.page>0
      &&descriptor.params.year_from===KOREA_SOURCE_SCOPE.year_from&&descriptor.params.for_sale===1,'request_scope');
    return request('offers',descriptor.params);
  };
}

export function assertKoreaCollectionEnabled(controls,policy={}) {
  need(policy.pausedMarkets?.korea!==true&&controls?.markets?.korea?.enabled===true
    &&controls?.sources?.encar_feed?.enabled===true,'disabled');
  return true;
}
