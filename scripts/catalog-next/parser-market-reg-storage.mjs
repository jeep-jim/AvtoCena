import {createHash} from 'node:crypto';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parseParserObjectList} from './parser-market-reg-list.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const failure = (code,diagnostic) => {
  const error = Error('parser_storage_' + code);
  if (diagnostic) Object.defineProperty(error,'storageDiagnostic',{value:Object.freeze(diagnostic),enumerable:true});
  return error;
};
const need = (v,c,diagnostic) => { if (!v) throw failure(c,diagnostic); };
const ETAG = /^"[^"\x00-\x20\x7f]{1,250}"$/;
const MiB = 1024 ** 2, SETTINGS = new Set(['catalog/operations/collection-controls-v1.json']);
const transient = new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED',
  'ENETUNREACH','EHOSTUNREACH','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const transientStatus = new Set([408,425,429,500,502,503,504]);
const LEASE_READ_MS = 120000, LEASE_READ_ATTEMPTS = 6;
const escaped = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');

/** Private REG transport with bounded GET retries and single conditional writes.
 * Lost write acknowledgements are resolved by the caller's exact readback;
 * neither state CAS nor a provider request is replayed by this adapter. */
export function createParserMarketRegStorage({market,environment = process.env,fetcher = fetch,clock = Date.now,
  pause = ms => new Promise(resolve => setTimeout(resolve,ms))} = {}) {
  const scope=parserMarketScope(market);
  const expected = {YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
    YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/'};
  for (const [key,value] of Object.entries(expected)) need(environment[key] === value,'configuration');
  const accessKeyId = environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID, secretAccessKey = environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
  need(typeof accessKeyId === 'string' && accessKeyId.length > 0 && typeof secretAccessKey === 'string' && secretAccessKey.length > 0,'credentials');
  let privacy=null,privacyReady=false,privacyEpoch=0;
  async function request(method,key,{query = {},body,headers = {},limit = 64 * MiB,settings = false,deadlineAt} = {}) {
    need(['GET','HEAD','PUT','POST'].includes(method),'method');
    if (key !== null) {
      if (settings) need(method === 'GET' && SETTINGS.has(key),'settings_scope');
      else scope.key(key);
    }
    const target = '/avtocena-staging-8120751' + (key === null ? '' : '/migration-staging/full-20261011/' + key);
    need(deadlineAt === undefined || Number.isFinite(deadlineAt),'deadline_input');
    const readOnly = method === 'GET' || method === 'HEAD';
    const area = settings ? 'controls' : key === scope.root + 'lease.json' ? 'lease'
      : (key ?? query.prefix ?? '').includes('/source/') ? 'source' : 'storage';
    const leaseRead = readOnly && area === 'lease';
    const deadline = Math.min(clock() + (leaseRead ? LEASE_READ_MS : 60000),deadlineAt ?? Infinity);
    const attempts = readOnly ? (leaseRead ? LEASE_READ_ATTEMPTS : 3) : 1;
    const diagnostic = (attempt,outcome) => ({method,area,...outcome,attempts:attempt});
    for (let attempt = 1; ; attempt++) {
      let remaining = deadline - clock();
      need(remaining > 0,'deadline',diagnostic(attempt - 1,{transportCode:'DEADLINE'}));
      const signed = signRawGcS3Request({method,host:'s3.regru.cloud',path:target,query,body:body ?? '',headers,
        region:'us-east-1',accessKeyId,secretAccessKey,at:clock()});
      remaining = deadline - clock();
      need(remaining > 0,'deadline',diagnostic(attempt - 1,{transportCode:'DEADLINE'}));
      const signal = AbortSignal.timeout(Math.min(readOnly ? 20000 : 60000,remaining));
      let response,stopped;
      try {
        const url='https://s3.regru.cloud'+signed.canonicalPath+(signed.canonicalQuery?'?'+signed.canonicalQuery:'');
        response = await fetcher(url,
        {method,headers:signed.headers,body,redirect:'error',signal});
        need(response && Number.isInteger(response.status) && typeof response.headers?.get==='function','response');
        if(response.redirected || response.url && response.url!==url || response.status>=300&&response.status<400) {
          try{void response.body?.cancel().catch(()=>{});}catch{}
          throw failure('redirect',diagnostic(attempt,{httpStatus:response.status}));
        }
        if (readOnly && transientStatus.has(response.status)) {
          // Headers establish this retryable read outcome. Do not retain an
          // error body or let draining it consume the remaining request budget.
          try { void response.body?.cancel().catch(() => {}); } catch {}
          stopped = failure('http',diagnostic(attempt,{httpStatus:response.status}));
        } else {
          const chunks = []; let count = 0;
          for await (const part of response.body ?? []) {
            count += part.byteLength; need(count <= limit,'response_size'); chunks.push(Buffer.from(part));
          }
          if (signal.aborted || clock() >= deadline) {
            stopped = failure(response ? 'incomplete' : 'transport',diagnostic(attempt,
              {transportCode:clock() >= deadline ? 'DEADLINE' : 'TIMEOUT'}));
          } else return {status:response.status,data:Buffer.concat(chunks,count),etag:response.headers.get('etag'),
            storageDiagnostic:diagnostic(attempt,{httpStatus:response.status})};
        }
      } catch (error) {
        const code = error?.cause?.code ?? error?.code;
        const retry = signal.aborted || transient.has(code);
        stopped = failure(response ? 'incomplete' : 'transport',diagnostic(attempt,
          {transportCode:signal.aborted ? 'TIMEOUT' : transient.has(code) ? code : 'UNCLASSIFIED'}));
        if (!retry || response && ![200,404].includes(response.status)) throw stopped;
      }
      if (attempt >= attempts || deadline - clock() <= 250) throw stopped;
      await pause(250);
    }
  }
  async function assertPrivateBucket() {
    const epoch=++privacyEpoch;privacyReady=false;let current;
    try {
      const acl=await request('GET',null,{query:{acl:''},limit:64*1024});
      need(acl.status===200,'bucket_acl',acl.storageDiagnostic);
      const owner=privateOwnerAcl(acl.data.toString());
      const policy=await request('GET',null,{query:{policy:''},limit:64*1024});
      current={owner,policySha256:nonGrantingPolicy(policy.status,policy.data.toString())};
      need(privacy===null||JSON.stringify(privacy)===JSON.stringify(current),'privacy_changed');
    } catch(error) {privacyReady=false;privacyEpoch++;throw error;}
    need(epoch===privacyEpoch,'privacy_verification_superseded');
    privacy=current;privacyReady=true;return {verified:true};
  }
  async function read(key,{deadlineAt} = {}) {
    need(privacyReady,'privacy_not_checked'); scope.key(key);
    need(deadlineAt === undefined || Number.isFinite(deadlineAt),'deadline_input');
    // Both observations share a fixed bound. A timed-out immutable create can
    // become visible between ACL=404 and body=200. Re-observe both reads rather
    // than reporting absence or exposing bytes without their own private ACL.
    // Writes, ETags, ownership and permission failures are never retried here.
    deadlineAt = Math.min(clock() + LEASE_READ_MS,deadlineAt ?? Infinity);
    for (let observation = 1; observation <= 3; observation++) {
      need(privacyReady,'privacy_not_checked');
      const acl = await request('GET',key,{query:{acl:''},limit:64*1024,deadlineAt});
      need(privacyReady,'privacy_not_checked');
      if (acl.status === 404) {
        const missing = await request('GET',key,{deadlineAt});
        need(privacyReady,'privacy_not_checked');
        if (missing.status === 404) return {found:false,etag:null,data:null};
        if (missing.status === 200 && observation < 3 && deadlineAt - clock() > 250) {
          await pause(250); continue;
        }
        throw failure('missing_changed',missing.storageDiagnostic);
      }
      need(acl.status === 200 && privateOwnerAcl(acl.data.toString()) === privacy.owner,'object_acl',acl.storageDiagnostic);
      const result = await request('GET',key,{deadlineAt});
      need(privacyReady,'privacy_not_checked');
      if (result.status === 404 && observation < 3 && deadlineAt - clock() > 250) {
        await pause(250); continue;
      }
      need(result.status === 200 && ETAG.test(result.etag ?? ''),'read',result.storageDiagnostic);
      return {found:true,etag:result.etag,data:result.data};
    }
  }
  async function write(key,bytes,condition,{deadlineAt} = {}) {
    need(privacyReady,'privacy_not_checked'); scope.key(key);
    need(Buffer.isBuffer(bytes) && (bytes.length > 0 || key.includes('/source/raw/') && key.endsWith('.bin'))
      && bytes.length <= 64*MiB,'write_bytes');
    need(condition && Object.keys(condition).length === 1,'write_condition');
    const headers = {'content-type':'application/octet-stream','x-amz-acl':'private'};
    if (condition.ifNoneMatch === '*') headers['if-none-match'] = '*';
    else {
      need(ETAG.test(condition.ifMatch ?? '') && !key.startsWith(scope.root + 'runs/')
        && !key.startsWith(scope.root + 'gc/completions/')
        && !key.startsWith(scope.root + 'gc/source-inventories/'),'write_condition');
      // Native REG conditional PUT expects the opaque ETag without HTTP quotes.
      headers['if-match'] = condition.ifMatch.slice(1,-1);
    }
    const result = await request('PUT',key,{body:bytes,headers,limit:64*1024,deadlineAt});
    need(privacyReady,'privacy_not_checked');
    need(result.status !== 409 && result.status !== 412,'conflict',result.storageDiagnostic);
    need(result.status === 200 || result.status === 201,'write',result.storageDiagnostic);
  }
  async function list(prefix) {
    need(privacyReady,'privacy_not_checked'); scope.prefix(prefix);
    const all = [], seenKeys = new Set(), seenCursors = new Set(); let cursor = null;
    for (;;) {
      const query = {'list-type':'2','max-keys':'1000','prefix':'migration-staging/full-20261011/' + prefix,'encoding-type':'url'};
      if (cursor !== null) query['continuation-token'] = cursor;
      const result = await request('GET',null,{query,limit:2*MiB});
      need(privacyReady,'privacy_not_checked');need(result.status === 200,'list',result.storageDiagnostic);
      const page = parseParserObjectList(result.data.toString(),{market,prefix,maxKeys:1000,cursor});
      for (const row of page.objects) { need(!seenKeys.has(row.key),'list_duplicate'); seenKeys.add(row.key); all.push(row); }
      if (!page.truncated) return all;
      need(!seenCursors.has(page.nextCursor),'list_cursor_loop'); seenCursors.add(page.nextCursor); cursor = page.nextCursor;
    }
  }
  async function remove(key,condition) {
    need(privacyReady,'privacy_not_checked'); scope.immutable(key);
    need(condition && Object.keys(condition).length === 1 && ETAG.test(condition.ifMatch ?? ''),'delete_condition');
    const before = await read(key);
    if (!before.found) return {removed:false,absent:true};
    need(before.etag === condition.ifMatch,'delete_changed');
    // Immutable create-only keys cannot be replaced. The state layer holds the
    // market lease and rechecks all retained generation dependencies before this
    // single-object delete. No bucket-wide or prefix deletion is available.
    const body = Buffer.from('<Delete><Object><Key>' + escaped('migration-staging/full-20261011/' + key) + '</Key></Object><Quiet>false</Quiet></Delete>');
    let unknown;
    try {
      const result = await request('POST',null,{query:{delete:''},body,limit:64*1024,
        headers:{'content-type':'application/xml','content-md5':createHash('md5').update(body).digest('base64')}});
      need(result.status === 200 && !result.data.toString().includes('<Error>'),'delete',result.storageDiagnostic);
    } catch (error) {
      const diagnostic = error?.storageDiagnostic;
      if (diagnostic?.method !== 'POST' || diagnostic.attempts !== 1
        || !(transientStatus.has(diagnostic.httpStatus) || transient.has(diagnostic.transportCode)
          || diagnostic.transportCode === 'TIMEOUT')) throw error;
      unknown = error;
    }
    // A lost acknowledgement is not authority for a second POST. Use exactly
    // the same bounded private absence readback as the acknowledged path; any
    // remaining object or failed/foreign observation keeps the outcome failed.
    // The caller's next deletion still needs its own fresh lease and guards.
    if (unknown) {
      const after = await read(key);
      if (after.found) throw unknown;
      return {removed:true,absent:true};
    }
    const after = await read(key); need(!after.found,'delete_not_confirmed');
    return {removed:true,absent:true};
  }
  async function readControls() {
    need(privacyReady,'privacy_not_checked');
    const epoch=privacyEpoch;
    const result = await request('GET','catalog/operations/collection-controls-v1.json',{settings:true,limit:MiB});
    need(privacyReady && privacyEpoch === epoch,'privacy_not_checked');
    need(result.status === 200,'controls',result.storageDiagnostic);
    try { return JSON.parse(result.data); } catch { throw failure('controls_json',result.storageDiagnostic); }
  }
  const source = Object.freeze({
    async read(key,options) { const row = await read(key,options); return row.data; },
    async list(prefix) { return (await list(prefix)).map(row => row.key); },
    async create(key,bytes,condition,options) { scope.immutable(key); await write(key,bytes,condition,options); },
  });
  return Object.freeze({market,root:scope.root,driver:'object',assertPrivateBucket,read,write,list,remove,readControls,source});
}
