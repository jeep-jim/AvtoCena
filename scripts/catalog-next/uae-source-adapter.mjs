import {autoApiChe168Client} from '../lib/auto-api-che168-client.mjs';
import {UAE_SOURCE_SCOPE,UAE_SOURCE_SCOPE_SHA256,requireUaeSource as need} from './uae-contract.mjs';
export {createUaePrefetchedPaidSourceAdapter} from './uae-source-prefetch.mjs';

/** Fixed paid DubiCars transport. The existing client's bounded GET/retry policy
 * remains intact; every actual attempt rechecks the owner's Uae switches. */
export function createUaePaidSourceAdapter({apiKey,fetchImpl,sleep,assertEnabled,deadlineAt,requestDelayMs=200}) {
  need(typeof fetchImpl==='function'&&typeof assertEnabled==='function','transport_capabilities');
  const deadline=Date.parse(deadlineAt);need(Number.isFinite(deadline),'deadline');
  const request=autoApiChe168Client({platform:'dubicars',apiKey,sleep,deadline,requestDelayMs,
    fetchImpl:async(input,options)=>{
      need(await assertEnabled()===true,'disabled');
      return fetchImpl(input,options);
    }});
  return async descriptor=>{
    need(descriptor?.platform==='dubicars'&&descriptor.endpoint==='offers'
      &&descriptor.scopeSha256===UAE_SOURCE_SCOPE_SHA256&&descriptor.deadlineAt===deadlineAt
      &&Object.keys(descriptor.params??{}).sort().join(',')==='page'
      &&Number.isSafeInteger(descriptor.params.page)&&descriptor.params.page>0,'request_scope');
    return request('offers',descriptor.params);
  };
}

export function assertUaeCollectionEnabled(controls,policy={}) {
  need(policy.pausedMarkets?.uae!==true&&controls?.markets?.uae?.enabled===true
    &&controls?.sources?.dubicars_feed?.enabled===true,'disabled');
  return true;
}
