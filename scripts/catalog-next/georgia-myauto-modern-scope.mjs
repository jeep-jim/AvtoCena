import {createHash} from 'node:crypto';

/** These four resources were observed in the current public browser UI. They
 * authorize no API request, redirect, authentication path or inferred asset. */
export const MYAUTO_MODERN_BROWSER_EVIDENCE = Object.freeze({
  path:'docs/operations/2026-12-05-georgia-myauto-browser1.json',
  sha256:'0ced9d2c7109d7814eded626e993b654b660c54d55a27f3962f140810b7df9bd',
});
export const MYAUTO_MODERN_SOURCE_ID = 'myauto_georgia_list';
export const MYAUTO_MODERN_MAX_BODY = 32 * 1024 * 1024;
export const MYAUTO_MODERN_HEADERS = Object.freeze({
  accept:'text/html,application/xhtml+xml,application/javascript,text/javascript,application/json;q=0.9,*/*;q=0.8',
  'accept-language':'en-US,en;q=0.9,ka;q=0.8',
  'accept-encoding':'identity',
  'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36',
});
export const MYAUTO_MODERN_RESOURCES = Object.freeze([
  {resourceId:'search-document',kind:'html',url:'https://myauto.ge/en/s/for-sell-cars-2015?vehicleType=0&bargainType=0&mansNModels=&yearFrom=2015&currId=3&mileageType=1&page=1&layoutId=1'},
  {resourceId:'runtime-script',kind:'javascript',url:'https://myauto.ge/build/js/runtime.af559aaa6d70.js'},
  {resourceId:'vendor-script',kind:'javascript',url:'https://myauto.ge/build/js/313.752145d5f108.js'},
  {resourceId:'main-script',kind:'javascript',url:'https://myauto.ge/build/js/main.b8a33ad2caa8.js'},
].map((resource,index)=>Object.freeze({...resource,sequence:index+1,sourceId:MYAUTO_MODERN_SOURCE_ID,
  route:'myauto-list',headers:MYAUTO_MODERN_HEADERS,cache:'no-store'})));
export const MYAUTO_MODERN_SCOPE = Object.freeze({version:1,kind:'browser-observed-myauto-four-public-resources-v1',
  evidence:MYAUTO_MODERN_BROWSER_EVIDENCE,resources:MYAUTO_MODERN_RESOURCES,
  maximumProviderRequests:4,requestsPerResource:1,redirect:'manual',credentials:'omit',
  retries:0,targetMinimumModelYear:2015,executeDownloadedScripts:false});
export const MYAUTO_MODERN_SCOPE_SHA256 = createHash('sha256').update(JSON.stringify(MYAUTO_MODERN_SCOPE)).digest('hex');
export const MYAUTO_MODERN_NO_AUTHORITY = Object.freeze({diagnosticOnly:true,sourceCompleteness:false,
  publicationAuthority:false,withdrawalAuthority:false});

export function checkedMyAutoModernBrowserEvidence(bytes) {
  if(!(bytes instanceof Uint8Array)||createHash('sha256').update(bytes).digest('hex')!==MYAUTO_MODERN_BROWSER_EVIDENCE.sha256)
    throw Error('georgia_myauto_modern_scope_evidence_sha');
  let value;try{value=JSON.parse(Buffer.from(bytes));}catch{throw Error('georgia_myauto_modern_scope_evidence_json');}
  const scripts=MYAUTO_MODERN_RESOURCES.slice(1).map(resource=>new URL(resource.url).pathname);
  if(value?.version!==1||value.kind!=='myauto-current-browser-search-observation-v1'
    ||value.filteredFirstPageUrl!==MYAUTO_MODERN_RESOURCES[0].url
    ||JSON.stringify(value.firstPartyScriptPaths)!==JSON.stringify(scripts)
    ||value.captchaInteractionPerformed!==false||value.sourceCollectionComplete!==false||value.sourceRowsImported!==0)
    throw Error('georgia_myauto_modern_scope_evidence');
  return {path:MYAUTO_MODERN_BROWSER_EVIDENCE.path,sha256:MYAUTO_MODERN_BROWSER_EVIDENCE.sha256,
    observedResourceCount:4,targetMinimumModelYear:2015,sourceCollectionComplete:false};
}
