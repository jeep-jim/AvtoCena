import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

// Exercise the actual isolated helper. Only the crypto primitive's test
// recipient is substituted for round-trip checks; the production key passed
// by that helper must first match the exact reviewed public-key hash.
const runtime=fs.readFileSync(new URL('../native/japan-drive-atomic-count/apps/web/lib/catalog/ajes-atomic-diagnostic-runtime.ts',import.meta.url),'utf8');
const begin='const ERROR_PUBLIC_KEY=',end='/** Finite summaries of provider wording';
assert.equal(runtime.split(begin).length,2);assert.equal(runtime.split(end).length,2);
const helper="import {constants,createHash,publicEncrypt} from 'node:crypto';\nconst hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');\n"+
 begin+runtime.split(begin)[1].split(end)[0]+'\nexport {sealProviderError,ERROR_PUBLIC_KEY,ERROR_KEY_SHA256};';
const compiled=transformSync(helper,{loader:'ts',format:'cjs',platform:'node'}).code;
const testKeys=crypto.generateKeyPairSync('rsa',{modulusLength:3072});
const keyHash='7a8daa2a4f99976d60b9e0db31164f0852aa54e8edd1ca3922dbe3fb19544b9d';
const password='SYNTHETIC P+/"\\&é',peer='2001:4860:4860::8888';
function fixture(mode='roundtrip'){
 const calls=[],module={exports:{}};
 const primitive=(options,bytes)=>{
  assert.equal(crypto.createHash('sha256').update(options.key).digest('hex'),keyHash);
  assert.equal(options.padding,crypto.constants.RSA_PKCS1_OAEP_PADDING);assert.equal(options.oaepHash,'sha256');
  assert.deepEqual(Object.keys(options).sort(),['key','oaepHash','padding']);assert(bytes.length<=256);
  calls.push({bytes:Buffer.from(bytes),original:bytes});
  if(mode==='throw')throw Error('SYNTHETIC_CRYPTO_FAILURE');
  if(mode==='wrong-size')return Buffer.alloc(383);
  return crypto.publicEncrypt({...options,key:mode==='native'?options.key:testKeys.publicKey},bytes);
 };
 const context=vm.createContext({module,exports:module.exports,Buffer,URLSearchParams,
  require:name=>{assert.equal(name,'node:crypto');return {...crypto,publicEncrypt:primitive};}},
  {codeGeneration:{strings:false,wasm:false}});
 new vm.Script(compiled).runInContext(context,{timeout:5000});
 return {api:module.exports,calls,seal:(value,pass=password,ip=peer)=>module.exports.sealProviderError(value,pass,ip),
  decrypt:envelope=>crypto.privateDecrypt({key:testKeys.privateKey,padding:crypto.constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},
   Buffer.from(envelope.ciphertext,'base64')).toString('utf8')};
}
test('the inline recipient is the reviewed RSA3072 public key and production encryption has fixed shape',()=>{
 const f=fixture('native'),key=crypto.createPublicKey(f.api.ERROR_PUBLIC_KEY);
 assert.equal(key.asymmetricKeyType,'rsa');assert.equal(key.asymmetricKeyDetails.modulusLength,3072);
 assert.equal(f.api.ERROR_KEY_SHA256,keyHash);
 const e=f.seal({error:'Synthetic explanatory text'});
 assert.deepEqual(Object.keys(e).sort(),['algorithm','ciphertext','keySha256']);
 assert.equal(e.algorithm,'RSA-OAEP-SHA256');assert.equal(e.keySha256,keyHash);
 assert.match(e.ciphertext,/^[A-Za-z0-9+/]{512}$/);assert.equal(Buffer.from(e.ciphertext,'base64').length,384);
 assert.equal(f.calls.length,1);assert(f.calls[0].original.every(byte=>byte===0));
});
test('one own known error string round-trips under synthetic RSA OAEP and ciphertext is randomized',()=>{
 for(const alias of ['error','Error','ERROR']){
  const f=fixture(),message='Synthetic explanation: parser rejected an expression.';
  const first=f.seal({[alias]:message,PRIVATE:'NEVER_SELECTED',message:'NEVER_SELECTED'}),second=f.seal({[alias]:message});
  assert.equal(f.decrypt(first),message);assert.equal(f.decrypt(second),message);assert.notEqual(first.ciphertext,second.ciphertext);
  assert.doesNotMatch(JSON.stringify(first),/Synthetic|NEVER_SELECTED|SYNTHETIC|4860/);
  assert(f.calls.every(call=>call.original.every(byte=>byte===0)));
 }
});
test('actual password and peer plus URI, form, JSON, unicode and base64 variants are redacted before encryption',()=>{
 const unicode=value=>Array.from({length:value.length},(_,i)=>'\\u'+value.charCodeAt(i).toString(16).padStart(4,'0')).join('');
 const forms=value=>[value,encodeURI(value),encodeURIComponent(value),encodeURIComponent(value).replace(/%[0-9A-F]{2}/g,s=>s.toLowerCase()),
  encodeURIComponent(value).replace(/%[0-9A-F]{2}/g,(s,i)=>i%2?s.toLowerCase():s),
  new URLSearchParams({v:value}).toString().slice(2),JSON.stringify(value).slice(1,-1),
  JSON.stringify(value).slice(1,-1).replace(/\//g,'\\/'),unicode(value),unicode(value).toUpperCase().replace(/\\U/g,'\\u'),
  Buffer.from(value).toString('base64'),Buffer.from(value).toString('base64url')];
 for(const secret of [password,peer])for(const value of forms(secret)){
  const f=fixture(),e=f.seal({error:'Cause '+value+' rejected'});
  assert(e);assert.equal(f.decrypt(e),'Cause [redacted] rejected');assert.equal(f.calls.length,1);
 }
});
test('unsupported, ambiguous, inherited, getter and overlong values never enter encryption',()=>{
 const f=fixture(),inherited=Object.create({error:'SYNTHETIC'});let getterReads=0;
 const accessor={};Object.defineProperty(accessor,'error',{get(){getterReads++;return 'SYNTHETIC';}});
 for(const value of [{},{message:'SYNTHETIC'},{code:'SYNTHETIC'},{error:null},{error:true},{error:17},{error:{}},{error:[]},
  {error:'one',Error:'two'},{Error:'one',ERROR:'two'},inherited,accessor,{error:'x'.repeat(257)},{error:'é'.repeat(129)}])
  assert.equal(f.seal(value),null);
 assert.equal(getterReads,0);assert.equal(f.calls.length,0);
 for(const missing of [null,'',undefined])assert.equal(f.api.sealProviderError({error:'SYNTHETIC'},missing,peer),null);
 assert.equal(f.seal({error:'SYNTHETIC'},password,''),null);assert.equal(f.calls.length,0);
});
test('unrelated percent escapes, unicode escapes, spacing and casing remain byte-identical',()=>{
 const f=fixture(),text='  Unknown %ab and \\u00e9 Cause: '+peer+' \r\n';
 assert.equal(f.decrypt(f.seal({error:text})),'  Unknown %ab and \\u00e9 Cause: [redacted] \r\n');
});
test('the cap is UTF8 bytes before and after redaction; overlong source errors are not truncated',()=>{
 const f=fixture();assert.equal(f.decrypt(f.seal({error:'é'.repeat(128)})),'é'.repeat(128));
 const before=f.calls.length;assert.equal(f.seal({error:'z'.repeat(257)}),null);
 assert.equal(f.seal({error:'a'.repeat(200)},'a'),null);assert.equal(f.calls.length,before);
});
test('crypto failure and wrong-size encryption stay null, with no raw text or exception export',()=>{
 for(const mode of ['throw','wrong-size']){
  const f=fixture(mode);assert.equal(f.seal({error:'SYNTHETIC_CAUSE'}),null);
  assert.equal(f.calls.length,1);assert(f.calls[0].original.every(byte=>byte===0));
 }
});
