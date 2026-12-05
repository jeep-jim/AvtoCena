import {createGeorgiaProviderCapture} from './georgia-provider-capture.mjs';
import {AUTOPAPA_SOURCE_ID,AUTOPAPA_HEADERS,autoPapaSourceUrl,parseAutoPapaSavedPage} from './georgia-autopapa-html.mjs';

const capture=createGeorgiaProviderCapture({sourceId:AUTOPAPA_SOURCE_ID,route:'autopapa-list',
  parserKind:'observed-autopapa-article-pager-v2',proofKind:'autopapa-observed-next-chain-proof-v2',
  headers:AUTOPAPA_HEADERS,urlForPage:autoPapaSourceUrl,parsePage:parseAutoPapaSavedPage,acceptedContentTypes:['text/html','application/xhtml+xml']});
export const collectAutoPapaProviderSource=capture.collect;
export const openAutoPapaProviderSource=capture.open;
export const AUTOPAPA_PROVIDER_SCOPE_SHA256=capture.scopeSha256;
