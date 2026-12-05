import {types as utilTypes} from 'node:util';
import {checkedEuropeSourcePolicy,europeSourcePolicySha256} from './europe-source-policy.mjs';
import {europeSourceScopeSha256} from './europe-source-contract.mjs';

const SEARCH_ORIGIN = 'https://suchen.mobile.de';
const API_ORIGIN = 'https://www.mobile.de';
const ROUTE_ID = 'first-registration-2015-plus';
const need = (value,code) => {if (!value) throw Error('europe_source_request_' + code);};

function fields(input,names) {
  need(input !== null && typeof input === 'object' && !utilTypes.isProxy(input)
    && !Array.isArray(input) && Object.getPrototypeOf(input) === Object.prototype,'input');
  const own = Reflect.ownKeys(input);
  need(own.length === names.length && own.every(name => names.includes(name)),'input');
  const descriptors = Object.getOwnPropertyDescriptors(input);
  need(names.every(name => Object.hasOwn(descriptors[name],'value')),'input');
  return Object.fromEntries(names.map(name => [name,descriptors[name].value]));
}

// Keep the historical adapter's two encoding steps: URLSearchParams for the
// nested search/detail URL, then encodeURIComponent for that whole URL. Never
// accept an origin, URL, transport option, credential or extra query from callers.
function apiUrl(kind,classic) {
  return `${API_ORIGIN}/consumer/api/search/${kind}?url=${encodeURIComponent(classic.toString())}`;
}

/** Pure request data, without fetch, environment, clock or collection authority.
 * `fr` is the adapter's FIRST-REGISTRATION field, not a production-year proof.
 * An open upper endpoint neither imposes the current year nor invents a date.
 * Preserve every returned raw row before interpreting its registration/year.
 * This filtered query does not prove coverage of listings without registration,
 * complete pagination, or an internally consistent upstream snapshot. A builder
 * is not evidence that the provider currently accepts the request's parameters.
 */
export function buildEuropeSearchRequest(input) {
  const {policy:rawPolicy,pageNumber} = fields(input,['policy','pageNumber']);
  const policy = checkedEuropeSourcePolicy(rawPolicy);
  need(Number.isSafeInteger(pageNumber) && pageNumber > 0,'page_number');
  const classic = new URL('/fahrzeuge/search.html',SEARCH_ORIGIN);
  classic.searchParams.set('isSearchRequest','true');
  classic.searchParams.set('vc','Car');
  classic.searchParams.set('fr',`${policy.scope.years.min}:`);
  classic.searchParams.set('pageNumber',String(pageNumber));
  // All powers/displacements and unspecified damage mean absence of those
  // filters; neither a positive-power lower bound nor dam=false is inherited.
  return Object.freeze({kind:'srp',routeId:ROUTE_ID,pageNumber,url:apiUrl('srp',classic),
    scopeSha256:europeSourceScopeSha256(policy.scope),policySha256:europeSourcePolicySha256(policy)});
}

/** IDs stay canonical decimal strings, so even a long exact ID is never rounded
 * through JavaScript Number. URLs and noncanonical/unsafe values are rejected.
 * A valid request ID does not establish that the returned detail has that ID;
 * the retained response parser must verify its independent source identity.
 */
export function buildEuropeDetailRequest(input) {
  const {sourceOfferId} = fields(input,['sourceOfferId']);
  need(typeof sourceOfferId === 'string' && /^[1-9]\d*$/.test(sourceOfferId),'source_offer_id');
  const classic = new URL('/fahrzeuge/details.html',SEARCH_ORIGIN);
  classic.searchParams.set('id',sourceOfferId);
  return Object.freeze({kind:'vip',sourceOfferId,url:apiUrl('vip',classic)});
}
