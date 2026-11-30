import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createLead} from '../apps/web/lib/lead-intake';
import {readChunkedDataJson,resetJsonStorageForTests} from '../apps/web/lib/data';
import {LEAD_CONSENT_VERSION,LEAD_CONSENT_TEXT} from '../apps/web/lib/privacy-documents';

test('lead consent remains mandatory and public submissions ignore retired advertising payloads',async()=>{
 const cwd=process.cwd(),driver=process.env.JSON_STORAGE_DRIVER,temp=fs.mkdtempSync(path.join(os.tmpdir(),'privacy-'));
 process.chdir(temp);process.env.JSON_STORAGE_DRIVER='local';resetJsonStorageForTests();
 const send=(extra:object,origin='https://avtocena.com')=>createLead(new Request('https://avtocena.com/api/leads',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Test',phone:'+79991234567',source:'home_lead_banner',requestMode:'generic',operationId:'privacy-test',...extra})}));
 const retiredPayload={metrikaClientId:'12345',yclid:'999',clickId:'advertising-click',externalClickId:'external-click',utmSource:'yandex'};
 try{
  assert.equal((await send({})).status,400);
  assert.equal((await send({personalDataConsent:true,personalDataConsentVersion:'old'})).status,400);
  assert.equal((await send({personalDataConsent:true,personalDataConsentVersion:'lead-consent-2026-10-02'})).status,400);
  assert.equal((await send({personalDataConsent:true,personalDataConsentVersion:LEAD_CONSENT_VERSION},'https://evil.example')).status,403);
  for(const [index,analyticsConsent] of [false,true].entries()){
   const response=await send({operationId:`privacy-${index}`,phone:`+7999123456${index}`,personalDataConsent:true,personalDataConsentVersion:LEAD_CONSENT_VERSION,personalDataConsentText:'FORGED',analyticsConsent,analyticsConsentVersion:'legacy',...retiredPayload,attribution:retiredPayload});
   assert.equal(response.status,200);
  }
  const leads=await readChunkedDataJson<any>('leads/leads.json',[]);
  assert.equal(leads.length,2);
  for(const lead of leads){
   assert.equal(lead.personalDataConsentText,LEAD_CONSENT_TEXT);
   assert.equal(lead.personalDataConsentVersion,LEAD_CONSENT_VERSION);
   assert.ok(lead.personalDataConsentAt);
  }
  const clients=await readChunkedDataJson<any>('clients/clients.json',[]);
  const events=await readChunkedDataJson<any>('cpa/events.json',[]);
  for(const row of [...leads,...clients,...events]){
   for(const key of ['analyticsConsent','analyticsConsentVersion','metrikaClientId','yclid'])assert.equal(Object.hasOwn(row,key),false,key);
   for(const key of ['metrikaClientId','yclid'])assert.equal(Object.hasOwn(row.attribution||{},key),false,`attribution.${key}`);
   assert.ok(!row.clickId&&!row.externalClickId&&!row.utmSource);
   assert.ok(!row.attribution?.clickId&&!row.attribution?.externalClickId&&!row.attribution?.utmSource);
  }
 }finally{
  process.chdir(cwd);
  if(driver===undefined)delete process.env.JSON_STORAGE_DRIVER;else process.env.JSON_STORAGE_DRIVER=driver;
  resetJsonStorageForTests();fs.rmSync(temp,{recursive:true,force:true});
 }
});
