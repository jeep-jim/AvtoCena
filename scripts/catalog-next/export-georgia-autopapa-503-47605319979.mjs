import {createHash,createPublicKey,publicEncrypt,constants} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {TARGET_IDENTITY,SOURCE_ID,RECEIPT_KEY,RAW_KEY,MAX_TOTAL_GETS,MAX_ELAPSED_MS,
 createAutoPapa503GetFence,checkedAutoPapa503Receipt,projectSavedAutoPapa503}
 from './inspect-georgia-autopapa-503-47605319979.mjs';

// This additive export is fixed to the receipt and 189 bytes independently
// verified by the preceding read-only inspector. It has no configurable pins.
export const RECEIPT_SHA256='84113cf3bb3e5817adcea680a7bac98f67eaea0cfb4aa0917b9cfdd1a17e1f57';
export const RAW_SHA256='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
export const RAW_BYTES=189,CIPHER_BYTES=384,ALGORITHM='RSA-3072-OAEP-SHA256';
export const PUBLIC_KEY_SHA256='5232a12318f2844298aeb5c3dbc04b70105ddee566791f9c894e9e6671d2cad4';
export const PUBLIC_KEY_PEM=`-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAxp9w3Jd84JlplfpsqBcP
iS/pV+bSyM8wh2yyUGcJwTzJQULIPwjalPUtjg7BMEUyOG7dFZWzLRSF4SmBRtlJ
o8Ca/gEAQGYGPj3GCbVqeeRLSYd7oek4cs1fmWoupc6PN5l75oryyVt5LLhtJtBa
d/UwFCVgRoBHmqi9FshoOS5FKmQnC03TaTkJB3pt7gal6mDuhZjfBCJU3PSvxbzu
V+LbOQqTY2XJ85OQrXyc7OJnHaERSIVncqC2Phi+GYO/dF4QRdaWRmH5BLSSYvBc
8s2y4NtBsojIvnq8fVqKv64g8qGvWmsIJKlCVXEPmeWWV3ngXejUtTA8tB463oql
Qr63QuFv7CFX3dX846MmeOAns7USPGLOabx3mEu+kbvf6I22wX3HlMLypB0CFSBX
U8xS6SMzGrOoimWrR8Z6VnScuhjUkU5Lq2a0ieOPkLnmfcoFqIIipyNhJdj6Kdxb
csS9Osjr2LM1Exadparwt+mxCfihipgZk/0+znqkDV6JAgMBAAE=
-----END PUBLIC KEY-----
`;
export const MARKER='.github/market-runs/georgia-autopapa-503-47605319979-encrypted.json';
export const OPERATION='export-georgia-autopapa-503-47605319979';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/export-georgia-autopapa-503-47605319979.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-autopapa-saved-503-encrypted-v1';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_503_export_'+code);};
const safeErrors=new Set(['receipt_pin','raw_pin','privacy','receipt_absent','raw_absent','encryption','native_changed']
 .map(code=>'georgia_autopapa_503_export_'+code));
need(hash(PUBLIC_KEY_PEM)===PUBLIC_KEY_SHA256,'public_key_pin');
const publicKey=createPublicKey(PUBLIC_KEY_PEM);
need(publicKey.type==='public'&&publicKey.asymmetricKeyType==='rsa'&&publicKey.asymmetricKeyDetails.modulusLength===3072,'public_key_shape');

export function verifyAutoPapa503ExportInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

export function checkedPinnedAutoPapa503Receipt(bytes){
 const receipt=checkedAutoPapa503Receipt(bytes);
 need(hash(bytes)===RECEIPT_SHA256,'receipt_pin');
 need(receipt.raw.bytes===RAW_BYTES&&receipt.raw.sha256===RAW_SHA256,'raw_pin');
 return receipt;
}

// Fixed public-key encryption only. The operational caller verifies both known
// plaintext pins and the actual private readback before reaching this helper.
export function encryptAutoPapa503Body(bytes){
 need(bytes instanceof Uint8Array&&bytes.length===RAW_BYTES,'encryption');
 const ciphertext=publicEncrypt({key:publicKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},bytes);
 need(ciphertext.length===CIPHER_BYTES,'encryption');
 return {algorithm:ALGORITHM,publicKeySha256:PUBLIC_KEY_SHA256,cipherBytes:CIPHER_BYTES,
  cipherBase64:ciphertext.toString('base64'),plaintextBytes:bytes.length,plaintextSha256:hash(bytes)};
}

export async function exportSavedAutoPapa503({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const started=clock(),report={version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},sourceId:SOURCE_ID,
  sequence:53,sourcePageNumber:43,attemptNumber:3,completed:false,startedAt:new Date(started).toISOString(),finishedAt:null,
  elapsedMs:0,privateBucketVerified:false,privateReceiptVerified:false,privateRawVerified:false,result:null,
  scope:{retainedOnly:true,diagnosticOnly:true,maximumTotalGets:MAX_TOTAL_GETS,maximumElapsedMs:MAX_ELAPSED_MS,
   listGets:0,storageWrites:0,sourceRequests:0,hostRequests:0,controlReads:0,marketStateReads:0,marketStateWrites:0,
   deleteRequests:0,plaintextIncluded:false,rawReportIncluded:false,fullReceiptChainVerified:false,
   captureCompletenessProven:false,publicationAuthority:false,withdrawalAuthority:false}};
 let fence,phase='configuration';
 try{
  fence=createAutoPapa503GetFence(fetcher,{clock});
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  phase='bucket_privacy';need((await storage.assertPrivateBucket())?.verified===true,'privacy');report.privateBucketVerified=true;
  phase='saved_receipt';const receipt=await storage.read(RECEIPT_KEY,{deadlineAt:fence.deadlineAt});
  need(receipt.found===true,'receipt_absent');report.privateReceiptVerified=true;
  phase='known_receipt_and_raw_pins';checkedPinnedAutoPapa503Receipt(receipt.data);fence.authorizeRaw(receipt.data);
  phase='saved_raw';const raw=await storage.read(RAW_KEY,{deadlineAt:fence.deadlineAt});
  need(raw.found===true,'raw_absent');report.privateRawVerified=true;
  phase='verified_encryption';const verified=projectSavedAutoPapa503(receipt.data,raw.data);
  need(verified.receipt.sha256===RECEIPT_SHA256&&verified.raw.bytes===RAW_BYTES&&verified.raw.sha256===RAW_SHA256,'raw_pin');
  report.result={receiptSha256:RECEIPT_SHA256,knownReceiptPinVerified:true,knownRawPinVerified:true,
   httpStatus:503,retryReason:'attempts_exhausted',responseHeaders:null,...encryptAutoPapa503Body(raw.data)};
  report.completed=true;
 }catch(error){
  const message=Object.getOwnPropertyDescriptor(error??{},'message')?.value;
  report.failure={phase,errorCode:safeErrors.has(message)?message:'georgia_autopapa_503_export_unavailable'};
 }finally{report.finishedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=fence?.counts()??null;}
 return report;
}

export async function autoPapa503ExportMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
 output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 try{
  need(argv.length===1&&['--verify','--export'].includes(argv[0]),'arguments');
  const invocation=verifyAutoPapa503ExportInvocation({root,environment});
  if(argv[0]==='--verify'){
   output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},verified:true,invocation,
    receiptSha256:RECEIPT_SHA256,plaintextBytes:RAW_BYTES,plaintextSha256:RAW_SHA256,publicKeySha256:PUBLIC_KEY_SHA256});return 0;
  }
  const report=await exportSavedAutoPapa503({environment,fetcher});
  need(JSON.stringify(invocation)===JSON.stringify(verifyAutoPapa503ExportInvocation({root,environment})),'native_changed');
  output({...report,invocation});return report.completed?0:1;
 }catch{output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},completed:false,errorCode:'georgia_autopapa_503_export_unavailable'});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await autoPapa503ExportMain();
