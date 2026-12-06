import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl,nonGrantingPolicy} from './private-storage.mjs';
const MARKETS = Object.freeze({
  green:Object.freeze(['green-stock','green-calculator','green-payment-rate']),
  georgia:Object.freeze(['myauto-list','myauto-detail','autopapa-list','autopapa-detail','retained-myauto']),
});
const GEORGIA_PROVIDER_ROUTES = Object.freeze({
  autopapa_georgia_open:Object.freeze(['autopapa-list','autopapa-detail']),
  myauto_georgia_list:Object.freeze(['myauto-list','myauto-detail']),
});
export function parserSourceRoot(market,identity) {
  if (!Object.hasOwn(MARKETS,market) || !identity || typeof identity !== 'object' || Array.isArray(identity)
    || Object.keys(identity).sort().join(',') !== 'attempt,revision,runId'
    || !['runId','attempt'].every(key => typeof identity[key] === 'string' && /^[1-9]\d*$/.test(identity[key]))
    || typeof identity.revision !== 'string' || !/^[a-f0-9]{40}$/.test(identity.revision))
    throw Error('parser_source_storage_identity');
  return 'catalog/market-rebuild/v1/' + market + '/runs/' + identity.runId + '/' + identity.attempt + '/source/';
}
/** Two physical provider captures may share one real native run identity.
 * This is a child namespace, never an alias or a fabricated run ID. */
export function parserProviderSourceRoot(market,identity,sourceId) {
  if(market!=='georgia'||typeof sourceId!=='string'||!Object.hasOwn(GEORGIA_PROVIDER_ROUTES,sourceId))throw Error('parser_source_storage_provider');
  return parserSourceRoot(market,identity)+'providers/'+sourceId+'/';
}

const HOST = 's3.regru.cloud',BUCKET = 'avtocena-staging-8120751',PREFIX = 'migration-staging/full-20261011/';
const MiB = 1024 ** 2,OBJECT_BYTES = 64 * MiB,ACL_BYTES = 64 * 1024;
const ETAG = /^"[^"\x00-\x20\x7f]{1,250}"$/;
const TRANSIENT = new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
  'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const TRANSIENT_HTTP = new Set([408,425,429,500,502,503,504]);
class StorageFailure extends Error {
  constructor(code,diagnostic) {
    super('parser_source_storage_' + code);
    if (diagnostic) Object.defineProperty(this,'storageDiagnostic',{value:Object.freeze(diagnostic),enumerable:true});
  }
}
const need = (value,code,diagnostic) => {if (!value) throw new StorageFailure(code,diagnostic);};
const positive = value => Number.isSafeInteger(value) && value > 0;
const immutableCondition = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === 1 && Object.hasOwn(value,'ifNoneMatch') && value.ifNoneMatch === '*';
const cancel = response => {try {void response.body?.cancel().catch(() => {});} catch { /* diagnostic only */ }};

/** Configured private REG capability for one Green or Georgia source capture.
 * No list, state/CAS, control, delete, alternate endpoint or generic key API.
 * read returns Uint8Array|null; create performs ONE If-None-Match PUT and does
 * not resolve unknown outcomes. The source collector owns exact readback.
 * Object/response bounds are the existing REG transport resource bounds; there
 * is no limit on cars, routes or pages. Bucket verification is explicit and
 * read checks each object's private ACL before returning its bytes.
 */
export function createParserSourceStorage({market,identity,providerSourceId,environment = process.env,fetcher = globalThis.fetch,
  clock = Date.now,pause = ms => new Promise(resolve => setTimeout(resolve,ms))} = {}) {
  const root = providerSourceId===undefined?parserSourceRoot(market,identity):parserProviderSourceRoot(market,identity,providerSourceId);
  const routes = providerSourceId===undefined?MARKETS[market]:GEORGIA_PROVIDER_ROUTES[providerSourceId];
  const expected = {YC_OBJECT_STORAGE_ENDPOINT:'https://' + HOST,YC_OBJECT_STORAGE_REGION:'us-east-1',
    YC_OBJECT_STORAGE_BUCKET:BUCKET,YC_OBJECT_STORAGE_PREFIX:PREFIX};
  for (const [name,value] of Object.entries(expected)) need(environment?.[name] === value,'configuration');
  const accessKeyId = environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,secretAccessKey = environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
  need(typeof accessKeyId === 'string' && /^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
    && typeof secretAccessKey === 'string' && secretAccessKey.length > 0 && secretAccessKey.length <= 1024
    && !/[\r\n\x00]/.test(secretAccessKey),'credentials');
  need(typeof fetcher === 'function' && typeof clock === 'function' && typeof pause === 'function','dependencies');
  let privacy = null,privacyReady = false,privacyEpoch = 0,lastClock = -Infinity;
  function now() {
    let value;try {value = clock();} catch {throw new StorageFailure('clock');}
    need(Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000 && value >= lastClock,'clock');
    lastClock = value;return value;
  }
  function checkedKey(value) {
    need(typeof value === 'string' && value.startsWith(root),'key');
    const tail = value.slice(root.length);
    if (tail === 'invocation.json' || tail === 'collection.json') return value;
    const page = /^(raw|response-receipts)\/([a-z][a-z0-9-]*)\/([1-9]\d*)\.(bin|json)$/.exec(tail);
    need(page && routes.includes(page[2]) && (page[1] === 'raw' ? page[4] === 'bin' : page[4] === 'json')
      && positive(Number(page[3])) && String(Number(page[3])) === page[3],'key');
    return value;
  }
  function deadline(value,maximum) {
    need(value === undefined || Number.isSafeInteger(value) && value > 0,'deadline_input');
    return Math.min(now() + maximum,value ?? Infinity);
  }
  async function pauseRead(deadlineAt,diagnostic) {
    need(deadlineAt - now() > 250,'deadline',diagnostic);
    try {await pause(250);} catch {throw new StorageFailure('pause',diagnostic);}
    need(deadlineAt > now(),'deadline',diagnostic);
  }
  async function request(method,key,{query = {},body,headers = {},limit = OBJECT_BYTES,deadlineAt} = {}) {
    need(method === 'GET' || method === 'PUT','method');
    if (key !== null) checkedKey(key);
    const endsAt = deadline(deadlineAt,60000),readOnly = method === 'GET',maxAttempts = readOnly ? 3 : 1;
    const target = '/' + BUCKET + (key === null ? '' : '/' + PREFIX + key);
    const part = Object.hasOwn(query,'acl') ? 'acl' : Object.hasOwn(query,'policy') ? 'policy' : 'body';
    const diagnostic = (attempt,outcome) => ({method,area:key === null ? 'bucket' : 'source',part,attempts:attempt,...outcome});
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let remaining = endsAt - now();
      need(remaining > 0,'deadline',diagnostic(attempt - 1,{transportCode:'DEADLINE'}));
      let signed;
      try {signed = signRawGcS3Request({method,host:HOST,path:target,query,body:body ?? '',headers,
        region:'us-east-1',accessKeyId,secretAccessKey,at:now()});}
      catch {throw new StorageFailure('signing');}
      remaining = endsAt - now();
      need(remaining > 0,'deadline',diagnostic(attempt - 1,{transportCode:'DEADLINE'}));
      const signal = AbortSignal.timeout(Math.min(readOnly ? 20000 : 60000,remaining));
      const url = 'https://' + HOST + signed.canonicalPath + (signed.canonicalQuery ? '?' + signed.canonicalQuery : '');
      let response,stopped;
      try {
        response = await fetcher(url,{method,headers:signed.headers,body,redirect:'error',signal});
        need(response && Number.isInteger(response.status) && response.status >= 100 && response.status <= 599
          && typeof response.headers?.get === 'function','response',diagnostic(attempt,{transportCode:'UNCLASSIFIED'}));
        if (response.redirected || response.url && response.url !== url || response.status >= 300 && response.status < 400) {
          cancel(response);throw new StorageFailure('redirect',diagnostic(attempt,{httpStatus:response.status}));
        }
        if (readOnly && TRANSIENT_HTTP.has(response.status)) {
          cancel(response);stopped = new StorageFailure('http',diagnostic(attempt,{httpStatus:response.status}));
        } else if (![200,201,404].includes(response.status)) {
          cancel(response);return {status:response.status,data:Buffer.alloc(0),etag:null,
            diagnostic:diagnostic(attempt,{httpStatus:response.status})};
        } else {
          const chunks = [];let size = 0;
          for await (const chunk of response.body ?? []) {
            need(chunk instanceof Uint8Array,'response_body',diagnostic(attempt,{transportCode:'UNCLASSIFIED'}));
            size += chunk.byteLength;
            need(Number.isSafeInteger(size) && size <= limit,'response_size',diagnostic(attempt,{httpStatus:response.status}));
            chunks.push(Buffer.from(chunk));
          }
          if (signal.aborted || now() >= endsAt) {
            stopped = new StorageFailure('incomplete',diagnostic(attempt,
              {transportCode:signal.aborted ? 'TIMEOUT' : 'DEADLINE'}));
          } else return {status:response.status,data:Buffer.concat(chunks,size),etag:response.headers.get('etag'),
            diagnostic:diagnostic(attempt,{httpStatus:response.status})};
        }
      } catch (error) {
        if (error instanceof StorageFailure) {cancel(response);throw error;}
        const code = error?.cause?.code ?? error?.code,retryable = signal.aborted || TRANSIENT.has(code);
        stopped = new StorageFailure(response ? 'incomplete' : 'transport',diagnostic(attempt,
          {transportCode:signal.aborted ? 'TIMEOUT' : TRANSIENT.has(code) ? code : 'UNCLASSIFIED'}));
        if (!retryable || response && ![200,404].includes(response.status)) throw stopped;
      }
      if (attempt === maxAttempts || endsAt - now() <= 250) throw stopped;
      await pauseRead(endsAt,stopped.storageDiagnostic);
    }
  }
  async function assertPrivateBucket({deadlineAt} = {}) {
    const epoch = ++privacyEpoch;privacyReady = false;
    let current;
    try {
      const endsAt = deadline(deadlineAt,120000);
      const acl = await request('GET',null,{query:{acl:''},limit:ACL_BYTES,deadlineAt:endsAt});
      need(acl.status === 200,'bucket_acl',acl.diagnostic);
      let owner;try {owner = privateOwnerAcl(acl.data.toString('utf8'));}
      catch {throw new StorageFailure('bucket_acl',acl.diagnostic);}
      const policy = await request('GET',null,{query:{policy:''},limit:ACL_BYTES,deadlineAt:endsAt});
      let policySha256;try {policySha256 = nonGrantingPolicy(policy.status,policy.data.toString('utf8'));}
      catch {throw new StorageFailure('bucket_policy',policy.diagnostic);}
      current = {owner,policySha256};
      need(privacy === null || JSON.stringify(current) === JSON.stringify(privacy),'privacy_changed');
    } catch (error) {
      // A real failed observation revokes every already-started verification.
      // Only a fresh invocation after this failure may restore the capability.
      privacyReady = false;privacyEpoch++;throw error;
    }
    // Keep this outside the failure handler: an older successful observation
    // must neither restore a revoked capability nor erase a newer valid one.
    need(epoch === privacyEpoch,'privacy_verification_superseded');
    privacy = current;privacyReady = true;
    return {verified:true};
  }
  async function read(key,{deadlineAt} = {}) {
    checkedKey(key);need(privacyReady,'privacy_not_checked');
    const endsAt = deadline(deadlineAt,120000);
    for (let observation = 1; observation <= 3; observation++) {
      need(privacyReady,'privacy_not_checked');
      const acl = await request('GET',key,{query:{acl:''},limit:ACL_BYTES,deadlineAt:endsAt});
      need(privacyReady,'privacy_not_checked');
      if (acl.status === 404) {
        const absent = await request('GET',key,{deadlineAt:endsAt});
        need(privacyReady,'privacy_not_checked');
        if (absent.status === 404) return null;
        if (absent.status === 200 && observation < 3 && endsAt - now() > 250) {
          // A write may become visible between the two reads. Its body cannot
          // be returned until a fresh ACL observation verifies this object.
          await pauseRead(endsAt,absent.diagnostic);continue;
        }
        throw new StorageFailure('missing_changed',absent.diagnostic);
      }
      need(acl.status === 200,'object_acl',acl.diagnostic);
      let objectOwner;try {objectOwner = privateOwnerAcl(acl.data.toString('utf8'));}
      catch {throw new StorageFailure('object_acl',acl.diagnostic);}
      need(objectOwner === privacy.owner,'object_acl',acl.diagnostic);
      const result = await request('GET',key,{deadlineAt:endsAt});
      need(privacyReady,'privacy_not_checked');
      if (result.status === 404 && observation < 3 && endsAt - now() > 250) {
        await pauseRead(endsAt,result.diagnostic);continue;
      }
      need(result.status === 200 && ETAG.test(result.etag ?? ''),'read',result.diagnostic);
      return result.data;
    }
  }
  async function create(key,bytes,condition,{deadlineAt} = {}) {
    checkedKey(key);need(privacyReady,'privacy_not_checked');
    need(bytes instanceof Uint8Array && bytes.byteLength <= OBJECT_BYTES
      && (bytes.byteLength > 0 || key.endsWith('.bin')),'create_bytes');
    need(immutableCondition(condition),'create_only');
    const body = Buffer.from(bytes);
    const result = await request('PUT',key,{body,deadlineAt,limit:ACL_BYTES,
      headers:{'content-type':'application/octet-stream','x-amz-acl':'private','if-none-match':'*'}});
    need(privacyReady,'privacy_not_checked');
    need(result.status !== 409 && result.status !== 412,'conflict',result.diagnostic);
    need(result.status === 200 || result.status === 201,'create',result.diagnostic);
  }
  return Object.freeze({root,assertPrivateBucket,read,create});
}
