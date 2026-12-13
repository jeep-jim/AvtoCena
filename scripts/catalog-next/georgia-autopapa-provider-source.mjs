import {createHash} from 'node:crypto';
import {parserProviderSourceRoot} from './parser-source-storage.mjs';
import {createGeorgiaProviderCapture,AUTOPAPA_QUEUE_FULL_RETRY_PROFILE} from './georgia-provider-capture.mjs';
import {AUTOPAPA_SOURCE_ID,AUTOPAPA_HEADERS,autoPapaSourceUrl,parseAutoPapaSavedPage,parseAutoPapaCyclePage,parseAutoPapaListingPage} from './georgia-autopapa-html.mjs';

const descriptor={sourceId:AUTOPAPA_SOURCE_ID,route:'autopapa-list',
  parserKind:'observed-autopapa-article-pager-v2',proofKind:'autopapa-observed-next-chain-proof-v2',
  headers:AUTOPAPA_HEADERS,urlForPage:autoPapaSourceUrl,parsePage:parseAutoPapaSavedPage,acceptedContentTypes:['text/html','application/xhtml+xml']};
// The default object remains the original v2 profile, including its scope hash
// and 30/90-second retry decisions. Legacy callers keep that collector; host
// captures explicitly select queueCapture together with the matching transport.
const capture=createGeorgiaProviderCapture(descriptor);
const queueCapture=createGeorgiaProviderCapture({...descriptor,retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE});
// Do not reinterpret archived queue receipts under the cycle grammar.
const sparseCapture=createGeorgiaProviderCapture({...descriptor,parserKind:'observed-autopapa-sparse-pager-v3',
 parsePage:parseAutoPapaCyclePage,retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE});
// The former cycle grammar is read-only. Its receipt hashes continue to
// select that grammar even after a new capture profile is installed.
export const AUTOPAPA_SPARSE_PROVIDER_SCOPE_SHA256=sparseCapture.scopeSha256;
const cycleCapture=createGeorgiaProviderCapture({...descriptor,parserKind:'observed-autopapa-short-listing-pager-v4',
 parsePage:parseAutoPapaListingPage,retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE});
export const collectAutoPapaCycleProviderSource=cycleCapture.collect;
export const AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256=cycleCapture.scopeSha256;
export const collectAutoPapaProviderSource=capture.collect;
export const collectAutoPapaQueueProviderSource=queueCapture.collect;
export const AUTOPAPA_PROVIDER_SCOPE_SHA256=capture.scopeSha256;
export const AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256=queueCapture.scopeSha256;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const need=(value,code)=>{if(!value)throw Error('georgia_provider_capture_'+code);};

/** Select only a committed, known profile from a hash-verified canonical
 * collection. The selected reader still verifies the full invocation, every
 * raw/receipt pair and original chronology; errors never fall back to another
 * policy. No caller or stored response can supply an executable retry rule. */
export async function openAutoPapaProviderSource(args={}){
  const {identity,storage,expectedCollectionSha256}=args,root=parserProviderSourceRoot('georgia',identity,AUTOPAPA_SOURCE_ID);
  need(identity.revision!=='0'.repeat(40)&&storage?.root===root&&typeof storage.read==='function'
    &&typeof storage.assertPrivateBucket==='function','context');
  need(/^[a-f0-9]{64}$/.test(expectedCollectionSha256??''),'collection_sha');
  await storage.assertPrivateBucket();const bytes=await storage.read(root+'collection.json');
  need(bytes instanceof Uint8Array&&bytes.length>0&&hash(bytes)===expectedCollectionSha256,'collection_pin');
  let collection;try{collection=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{throw Error('georgia_provider_capture_record_json');}
  need(collection!==null&&typeof collection==='object'&&!Array.isArray(collection)&&json(collection).equals(Buffer.from(bytes)),'record_encoding');
  const selected=collection.scopeSha256===capture.scopeSha256?capture:collection.scopeSha256===queueCapture.scopeSha256?queueCapture:
   collection.scopeSha256===sparseCapture.scopeSha256?sparseCapture:
   collection.scopeSha256===cycleCapture.scopeSha256?cycleCapture:null;
  need(selected!==null,'scope');return selected.open(args);
}
