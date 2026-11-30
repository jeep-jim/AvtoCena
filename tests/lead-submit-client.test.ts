import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {LEAD_CONSENT_VERSION} from '../apps/web/lib/privacy-documents';

test('lead submission preserves consent and dealer context without browser tracking or extra requests',async()=>{
 const dir=mkdtempSync(join(process.cwd(),'.lead-submit-client-'));
 const original=new Map<string,PropertyDescriptor|undefined>();
 const set=(key:string,value:unknown)=>{original.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});};
 let trackingReads=0;
 const forbidden=()=>{trackingReads++;throw Error('Submission must not inspect tracking state');};
 const calls:Array<{url:string;payload:any}>=[];
 try{
  const outfile=join(dir,'lead-client.cjs');
  await build({entryPoints:['apps/web/lib/lead-submit-client.ts'],outfile,bundle:true,platform:'node',format:'cjs',packages:'external',logLevel:'silent',plugins:[{name:'miniapp',setup(b){b.onResolve({filter:/telegram-miniapp$/},()=>({path:'miniapp',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const syncMiniAppPresentation=()=>false;',loader:'js'}));}}]});
  const browser={};Object.defineProperty(browser,'ym',{get:forbidden});
  const document={querySelector:()=>({dataset:{dealerContext:'dealer_topavto'}})};Object.defineProperty(document,'cookie',{get:forbidden});
  set('window',browser);set('document',document);set('localStorage',{getItem:forbidden,setItem:forbidden});set('sessionStorage',{getItem:forbidden,setItem:forbidden});
  set('fetch',async(url:string,init:RequestInit)=>{calls.push({url,payload:JSON.parse(String(init.body))});return Response.json({ok:true,id:'saved-lead'});});
  const {leadFetch}=createRequire(import.meta.url)(outfile);
  const response=await leadFetch('/api/leads',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({operationId:'lead-operation',name:'Test',phone:'+79991234567',personalDataConsent:true})});
  assert.equal(response.status,200);assert.equal(calls.length,1);assert.equal(calls[0].url,'/api/leads');
  assert.deepEqual(calls[0].payload,{operationId:'lead-operation',name:'Test',phone:'+79991234567',personalDataConsent:true,personalDataConsentVersion:LEAD_CONSENT_VERSION,dealerId:'dealer_topavto',submissionChannel:'site'});
  assert.equal(trackingReads,0);
  const privacy=await leadFetch('/api/privacy-request',{method:'POST',body:JSON.stringify({operationId:'privacy-operation',name:'Test',message:'Delete my data'})});
  assert.equal(privacy.status,200);assert.equal(calls.length,2);assert.deepEqual(calls[1].payload,{operationId:'privacy-operation',name:'Test',message:'Delete my data'});assert.equal(trackingReads,0);
 }finally{
  for(const [key,descriptor] of original){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  rmSync(dir,{recursive:true,force:true});
 }
});
