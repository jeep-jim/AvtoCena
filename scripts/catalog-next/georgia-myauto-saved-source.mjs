import {createGeorgiaProviderCapture} from './georgia-provider-capture.mjs';
import {MYAUTO_SOURCE_ID,MYAUTO_SOURCE_HEADERS,myAutoSourceUrl,parseMyAutoSavedPage} from './georgia-myauto-json.mjs';

const capture=createGeorgiaProviderCapture({sourceId:MYAUTO_SOURCE_ID,route:'myauto-list',
  parserKind:'observed-myauto-products-data-items-v1',proofKind:'myauto-observed-data-meta-page-proof-v1',
  headers:MYAUTO_SOURCE_HEADERS,urlForPage:myAutoSourceUrl,parsePage:parseMyAutoSavedPage,acceptedContentTypes:['application/json']});
export const collectMyAutoSavedSource=capture.collect;
export const openMyAutoSavedSource=capture.open;
export const MYAUTO_PROVIDER_SCOPE_SHA256=capture.scopeSha256;
