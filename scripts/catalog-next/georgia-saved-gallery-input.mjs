import {createHash,createPublicKey,publicEncrypt,randomBytes,createCipheriv,constants} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {signRawGcS3Request,signImmutableS3FilePut} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl,nonGrantingPolicy} from './private-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';

// One already-observed response, not a source collection or market witness.
// No HTML, private key or general storage credential is included in the report.
export const RAW_BYTES=54708;
export const RAW_SHA256='97915100374c2adbd4648c870a5102ddd6d980b2cacd7059831a65d107f7789b';
export const PUBLIC_KEY_SHA256='8e185a81a0488cd28fd0d17388641aa6e4bf2faa3c17a9923760db1f8f6170d5';
export const PUBLIC_KEY_PEM=[
 '-----BEGIN PUBLIC KEY-----',
 'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEArCO+5aBIL/1rzz0CbviW',
 'shfSHJIn01awK2uDv+zEdDC4vHZIOTTCiBEdptZD6kNFq3FTLldJnB+Ik5kXtwx/',
 'u+iumyr/i3TS7oj2EUuljxMhcLgiFuw8MXNnDNpCHkq8mLH1KPreXsEKZYZNd24O',
 'svj/oI4WJntxIMPpw14uH6Zs3l982+yo/VQqpQ/fOi0wsg2RMMTEwNn84qIw2PkE',
 '4J6ohEV6v+Cr1juMiuxH0JcCS1bxmzn1jBTwKvzDggEMpRt3IvcjNKePLguYOJO7',
 'i/UaMWROZOXsvRvLDWRQBDqeuc1sJqm+onudwP6g9Z5D9HeyRnoDD0B23yrvZq4O',
 'sv/L1o3fXgyxDRuNVYEZ1sZ9F0FgtTvrOdhW0JdYTBYqIXBlQHA8jATLVJXiDf4n',
 'dFqQHCKeQX0XENn+d1o+9NNJApOF20rNPOkStsPFpRIt8NPQDFCArjKvkI/loub8',
 '/czac16yd95fDkBu1J74EA8xFVhdMhgbyV4ARdJKwPkTAgMBAAE=',
 '-----END PUBLIC KEY-----','',
].join('\n');
export const SOURCE=Object.freeze({sourceId:'autopapa_georgia_open',sourceOfferId:'900410',
 offerId:'e9d3c1484e17b816f8a8be2a',url:'https://autopapa.ge/en/usd/chevrolet/trailblazer/900410',
 observedAt:'2026-12-07T01:24:11.350Z',httpStatus:200});
export const MARKER='.github/market-runs/georgia-saved-gallery-900410-input.json';
export const OPERATION='issue-georgia-saved-gallery-900410-input-v1';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-saved-input.yml@refs/heads/main';
export const KIND='georgia-saved-gallery-900410-input-v1';
export const MAX_ELAPSED_MS=45000,CLIENT_USE_MS=300000;
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),HOST='s3.regru.cloud';
const BUCKET='avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',MAX_RESPONSE_BYTES=65536;
const CONTENT_TYPE='text/html; charset=utf-8';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_saved_input_'+code);};
const safeCodes=new Set(['configuration','credentials','owner','invocation','arguments','deadline',
 'response','redirect','response_size','transport','bucket_acl','bucket_policy','privacy',
 'native_changed','encryption'].map(code=>'georgia_saved_input_'+code));
need(hash(PUBLIC_KEY_PEM)===PUBLIC_KEY_SHA256,'public_key_pin');
const publicKey=createPublicKey(PUBLIC_KEY_PEM);
need(publicKey.type==='public'&&publicKey.asymmetricKeyType==='rsa'
 &&publicKey.asymmetricKeyDetails.modulusLength===3072,'public_key_shape');

export function savedGalleryInputKey(owner){
 need(owner&&Object.keys(owner).sort().join(',')==='attempt,revision,runId'
  &&typeof owner.runId==='string'&&/^[1-9]\d*$/.test(owner.runId)&&Number.isSafeInteger(Number(owner.runId))
  &&owner.attempt==='1'&&typeof owner.revision==='string'&&/^[a-f0-9]{40}$/.test(owner.revision)&&owner.revision!=='0'.repeat(40),'owner');
 return parserMarketScope('georgia').immutable('catalog/market-rebuild/v1/georgia/runs/'+owner.runId+
  '/1/source/raw/autopapa-detail/900410.bin');
}

export function verifySavedGalleryInputInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='issue','invocation');
 const invocation=verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 savedGalleryInputKey(owner);
 return {...invocation,owner};
}

function credentials(environment){
 for(const [key,value]of Object.entries({YC_OBJECT_STORAGE_ENDPOINT:'https://'+HOST,YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:BUCKET,YC_OBJECT_STORAGE_PREFIX:PREFIX}))need(environment[key]===value,'configuration');
 const accessKeyId=environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,secretAccessKey=environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 need(typeof accessKeyId==='string'&&/^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
  &&typeof secretAccessKey==='string'&&secretAccessKey.length>0&&secretAccessKey.length<=1024
  &&!(/[\r\n\x00]/.test(secretAccessKey)),'credentials');
 return {accessKeyId,secretAccessKey,region:'us-east-1'};
}

function sealPut(binding,put){
 const plaintext=Buffer.from(JSON.stringify(put)),aad=Buffer.from(JSON.stringify(binding)),key=randomBytes(32),iv=randomBytes(12);
 need(plaintext.length>0&&plaintext.length<=8192,'encryption');
 try{
  const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);
  const ciphertext=Buffer.concat([cipher.update(plaintext),cipher.final()]);
  const wrapped=publicEncrypt({key:publicKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key);
  need(wrapped.length===384,'encryption');
  return {algorithm:'RSA-3072-OAEP-SHA256+AES-256-GCM',publicKeySha256:PUBLIC_KEY_SHA256,binding,
   aadSha256:hash(aad),wrappedKeyBase64:wrapped.toString('base64'),nonceBase64:iv.toString('base64'),
   tagBase64:cipher.getAuthTag().toString('base64'),ciphertextBytes:ciphertext.length,
   ciphertextSha256:hash(ciphertext),ciphertextBase64:ciphertext.toString('base64')};
 }finally{key.fill(0);plaintext.fill(0);}
}

/** Issue one encrypted, body-bound conditional PUT. The issuer itself performs
 * only bucket ACL/policy GETs. Header SigV4 has no server-expiry field:
 * clientUseBefore is a client-side deadline, not a claimed server TTL.
 * If-None-Match:* prevents overwriting an object after its successful creation.
 * Upload and private readback remain separate, unproven operations. */
export async function issueSavedGalleryInput({owner,environment=process.env,fetcher=fetch,clock=Date.now,assertInvocation}={}){
 const started=clock(),requests={gets:0,responseBytes:0,puts:0,posts:0,deletes:0};
 const report={version:1,kind:KIND,completed:false,capabilityIssued:false,privateBucketVerified:false,
  uploadPerformedByIssuer:false,rawReadbackVerified:false,owner:null,input:null,source:{...SOURCE},envelope:null,
  startedAt:new Date(started).toISOString(),finishedAt:null,elapsedMs:0,
  scope:{maximumTotalGets:2,maximumElapsedMs:MAX_ELAPSED_MS,maximumObjectCreates:1,nativeStorageWrites:0,
   sourceRequests:0,hostRequests:0,stateReads:0,stateWrites:0,listRequests:0,deleteRequests:0,
   plaintextIncluded:false,plaintextCredentialsIncluded:false,generalStorageCredentialsIncluded:false,sourceCollectionComplete:false,
   marketCoverageComplete:false,publicationAuthority:false,withdrawalAuthority:false},
  requests};
 let phase='configuration';
 try{
  const key=savedGalleryInputKey(owner),auth=credentials(environment);
  need(typeof assertInvocation==='function','invocation');
  report.owner={...owner};report.input={key,bytes:RAW_BYTES,sha256:RAW_SHA256,contentType:CONTENT_TYPE};
  const fresh=async()=>{
   need(Number.isFinite(clock())&&clock()>=started&&clock()-started<MAX_ELAPSED_MS,'deadline');
   await assertInvocation();
   need(clock()>=started&&clock()-started<MAX_ELAPSED_MS,'deadline');
  };
  async function getPrivacy(part){
   await fresh();need(requests.gets<2,'response');
   const signed=signRawGcS3Request({method:'GET',host:HOST,path:'/'+BUCKET,query:{[part]:''},at:clock(),...auth});
   const url='https://'+HOST+signed.canonicalPath+'?'+signed.canonicalQuery;
   const signal=AbortSignal.timeout(Math.min(15000,MAX_ELAPSED_MS-(clock()-started)));
   let response;requests.gets++;
   try{response=await fetcher(url,{method:'GET',headers:signed.headers,redirect:'error',credentials:'omit',cache:'no-store',signal});}
   catch{throw Error('georgia_saved_input_transport');}
   need(response&&Number.isInteger(response.status)&&typeof response.headers?.get==='function','response');
   need(!response.redirected&&(!response.url||response.url===url)&&!(response.status>=300&&response.status<400),'redirect');
   const chunks=[];let bytes=0;
   try{for await(const chunk of response.body??[]){
    bytes+=chunk.byteLength;requests.responseBytes+=chunk.byteLength;
    need(bytes<=MAX_RESPONSE_BYTES&&requests.responseBytes<=MAX_RESPONSE_BYTES*2,'response_size');
    chunks.push(Buffer.from(chunk));
   }}catch(error){
    if(error?.message==='georgia_saved_input_response_size')throw error;
    throw Error('georgia_saved_input_transport');
   }
   need(!signal.aborted,'deadline');await fresh();
   return {status:response.status,text:Buffer.concat(chunks,bytes).toString('utf8')};
  }
  phase='bucket_acl';const acl=await getPrivacy('acl');need(acl.status===200,'bucket_acl');
  try{privateOwnerAcl(acl.text);}catch{throw Error('georgia_saved_input_privacy');}
  phase='bucket_policy';const policy=await getPrivacy('policy');
  try{nonGrantingPolicy(policy.status,policy.text);}catch{throw Error('georgia_saved_input_bucket_policy');}
  report.privateBucketVerified=true;
  phase='exact_put_encryption';await fresh();
  const issuedAt=new Date(clock()).toISOString(),clientUseBefore=new Date(clock()+CLIENT_USE_MS).toISOString();
  const binding={kind:KIND,owner:{...owner},input:{...report.input},source:{...SOURCE},issuedAt,clientUseBefore};
  const signed=signImmutableS3FilePut({method:'PUT',host:HOST,path:'/'+BUCKET+'/'+PREFIX+key,
   payloadSha256:RAW_SHA256,headers:{'content-length':String(RAW_BYTES),'content-type':CONTENT_TYPE,
    'if-none-match':'*','x-amz-acl':'private'},at:Date.parse(issuedAt),...auth});
  need(signed.canonicalQuery==='','encryption');
  const envelope=sealPut(binding,{version:1,...binding,kind:'georgia-saved-gallery-exact-put-v1',
   method:'PUT',url:'https://'+HOST+signed.canonicalPath,headers:signed.headers});
  phase='final_invocation';await fresh();
  report.envelope=envelope;report.capabilityIssued=true;report.completed=true;
 }catch(error){
  const code=Object.getOwnPropertyDescriptor(error??{},'message')?.value;
  report.envelope=null;report.failure={phase,errorCode:safeCodes.has(code)?code:'georgia_saved_input_unavailable'};
 }finally{report.finishedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;}
 return report;
}

export async function savedGalleryInputMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
 clock=Date.now,output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 try{
  need(argv.length===1&&['--verify','--issue'].includes(argv[0]),'arguments');
  const invocation=verifySavedGalleryInputInvocation({root,environment});
  if(argv[0]==='--verify'){
   output({version:1,kind:KIND,verified:true,invocation,input:{key:savedGalleryInputKey(invocation.owner),
    bytes:RAW_BYTES,sha256:RAW_SHA256},publicKeySha256:PUBLIC_KEY_SHA256});return 0;
  }
  const assertInvocation=async()=>need(JSON.stringify(invocation)===
   JSON.stringify(verifySavedGalleryInputInvocation({root,environment})),'native_changed');
  const report=await issueSavedGalleryInput({owner:invocation.owner,environment,fetcher,clock,assertInvocation});
  await assertInvocation();output({...report,invocation});return report.completed?0:1;
 }catch{output({version:1,kind:KIND,completed:false,capabilityIssued:false,envelope:null,errorCode:'georgia_saved_input_unavailable'});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await savedGalleryInputMain();
