import {autoApiMobiledeClient} from '../lib/auto-api-mobilede-client.mjs';
import {EUROPE_SOURCE_SCOPE,EUROPE_SOURCE_SCOPE_SHA256,requireEuropeSource as need} from './europe-contract.mjs';
export {createEuropePrefetchedPaidSourceAdapter} from './europe-source-prefetch.mjs';

/** Fixed paid mobile.de transport. The existing client's bounded GET/retry policy
 * remains intact; every actual attempt rechecks the owner's Europe switches. */
export function createEuropePaidSourceAdapter({apiKey,fetchImpl,sleep,assertEnabled,deadlineAt,requestDelayMs=200}) {
  need(typeof fetchImpl==='function'&&typeof assertEnabled==='function','transport_capabilities');
  const deadline=Date.parse(deadlineAt);need(Number.isFinite(deadline),'deadline');
  const request=autoApiMobiledeClient({platform:'mobilede',apiKey,sleep,deadline,requestDelayMs,
    fetchImpl:async(input,options)=>{
      need(await assertEnabled()===true,'disabled');
      return fetchImpl(input,options);
    }});
  return async descriptor=>{
    need(descriptor?.platform==='mobilede'&&descriptor.endpoint==='offers'
      &&descriptor.scopeSha256===EUROPE_SOURCE_SCOPE_SHA256&&descriptor.deadlineAt===deadlineAt
      &&Object.keys(descriptor.params??{}).sort().join(',')==='page'
      &&Number.isSafeInteger(descriptor.params.page)&&descriptor.params.page>0,'request_scope');
    return request('offers',descriptor.params);
  };
}

export function assertEuropeCollectionEnabled(controls,policy={}) {
  need(policy.pausedMarkets?.europe!==true&&controls?.markets?.europe?.enabled===true
    &&controls?.sources?.mobilede_feed?.enabled===true,'disabled');
  return true;
}
