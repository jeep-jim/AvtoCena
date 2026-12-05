import {createHash} from 'node:crypto';
import {parserSourceRoot} from '../../scripts/catalog-next/parser-source-storage.mjs';
import {GEORGIA_SAVED_OBSERVATION} from '../../scripts/catalog-next/georgia-saved-source-analysis.mjs';
import {MYAUTO_SAVED_SEARCH_DOCUMENT} from '../../scripts/catalog-next/georgia-myauto-discovery.mjs';
export const hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)+'\n');
export const SYNTHETIC_MY_AUTO=`<!doctype html><html><body>
<form id="catalog" method="get" action="/en/search?year_from=2015&amp;token=PRIVATE_TOKEN">
<select name="year_from"><option value="">Any</option><option value="2015">2015</option><option selected value="2020">2020</option></select>
<select name="year_to"><option value="2015">2015</option><option value="2026">2026</option></select>
<input name="page" type="hidden" value="2"><input type="checkbox" name="year_min" value="2015">
<input type="hidden" name="listing_id" value="78349126"><input type="text" name="price" value="92763">
<input type="text" name="phone" value="PRIVATE_PHONE"><input name="__proto__" value="PRIVATE_VALUE">
<button type="submit" name="search" formaction="/en/search">Go</button></form>
<form method="post" action="/en/login"><input name="email" value="PERSONAL_EMAIL@example.invalid"><input name="password" type="password" value="PRIVATE_PASSWORD"></form>
<input name="year_min" form="catalog" type="number" value="2015">
<script src="/assets/js/search.8cc76d9a.js?token=PRIVATE_SCRIPT_TOKEN"></script>
<script src="https://outside.invalid/private-user.js"></script>
<script>
  var inventory = {items:[{id:78349126,price:92763,phone:'PRIVATE_PHONE',name:'PERSONAL_NAME'}],filters:{year_from:2015},nested:{safe:true}};
  window.searchApi = '/en/search?year_from=2015&token=PRIVATE_API_TOKEN';
  window.bootstrap = [{id:78349126,price:92763}];
  function searchVehicles(filters){ $.ajax({url:'/en/ajax/search',method:'POST',data:{year_from:filters.year_from,page:filters.page,token:'PRIVATE_AJAX_TOKEN'}}); }
  fetch('/api/v1/products?page=2&listing_id=78349126',{method:'POST',body:{private:'PRIVATE_BODY'}});
  fetch('/api/v1/products', {method:runtimeVerb});
  xhr.open('GET', '/en/pr/78349126/toyota-camry');
  axios.get('/en/search?price=92763&year_from=2015');
  fetch('https://outside.invalid/PRIVATE_EXTERNAL');
  const nestedMarkup = '<form action="/en/phantom"><input name="year_from" value="2015"></form>';
  globalThis.discoveryExecuted = true;
  Object.prototype.discoveryPolluted = 'PRIVATE_PROTOTYPE';
</script></body></html>`;
export function discoveryFixture({html=SYNTHETIC_MY_AUTO,mutate}={}){
  const identity=structuredClone(MYAUTO_SAVED_SEARCH_DOCUMENT.identity),root=parserSourceRoot('georgia',identity),objects=new Map();
  const authority={diagnosticOnly:true,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false};
  const put=(tail,value)=>{const bytes=value instanceof Uint8Array?Buffer.from(value):json(value),key=root+tail;objects.set(key,bytes);return {key,bytes:bytes.length,sha256:hash(bytes)};};
  const startedAt='2026-12-05T16:34:30.000Z',finishedAt='2026-12-05T16:34:59.000Z';
  const invocation={version:1,kind:'georgia-source-followup-invocation-v1',identity,startedAt,history:GEORGIA_SAVED_OBSERVATION,
    scope:{autopapaNetworkRequests:0,myautoMaximumRequests:2,initialUrl:'https://www.myauto.ge/en/main',follow:'observed_same_domain_canonical_only',redirect:'manual',credentials:'omit',targetMinimumModelYear:2015},...authority};
  mutate?.('invocation',invocation);const invocationPin=put('invocation.json',invocation),pins=[];
  for(const sequence of [1,2]){
    const body=Buffer.from(sequence===1?'PRIVATE_REDIRECT_BODY':html),raw=put('raw/myauto-list/'+sequence+'.bin',body);
    const receipt={version:1,kind:'georgia-source-followup-response-v1',identity,sequence,invocationSha256:invocationPin.sha256,
      requestedAt:sequence===1?'2026-12-05T16:34:39.000Z':'2026-12-05T16:34:50.000Z',
      receivedAt:sequence===1?'2026-12-05T16:34:40.172Z':MYAUTO_SAVED_SEARCH_DOCUMENT.observedAt,
      response:{sourceId:'myauto_georgia_list',sequence,requestUrl:sequence===1?'https://www.myauto.ge/en/main':'https://myauto.ge/en/main',httpStatus:sequence===1?301:200,
        contentType:'text/html',locations:sequence===1?['https://myauto.ge/en/main']:[],bodyBytes:body.length,bodySha256:hash(body)},raw,failure:null};
    mutate?.('receipt'+sequence,receipt);pins.push(put('response-receipts/myauto-list/'+sequence+'.json',receipt));
  }
  const collection={version:1,kind:'georgia-source-followup-collection-v1',identity,invocation:invocationPin,history:GEORGIA_SAVED_OBSERVATION,
    sourceReceipts:pins,startedAt,finishedAt,...authority};mutate?.('collection',collection);const pin=put('collection.json',collection);
  const body=objects.get(root+'raw/myauto-list/2.bin'),reference={...MYAUTO_SAVED_SEARCH_DOCUMENT,identity,collectionSha256:pin.sha256,rawSha256:hash(body),bytes:body.length};
  const calls=[];return {root,objects,reference,calls,storage:{root,assertPrivateBucket:async()=>calls.push('private'),read:async key=>{calls.push(key);return objects.has(key)?Buffer.from(objects.get(key)):null;}}};
}
