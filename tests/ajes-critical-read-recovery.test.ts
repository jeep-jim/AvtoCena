import './helpers/server-only-hook.mjs';
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createCipheriv,createHash} from 'node:crypto';
import {AjesUnavailable,createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {japanCatalogSearchParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {readFilteredAjesPage} from '../apps/web/lib/catalog/ajes-filtered-page';
import {ajesPassword,withAjesPageSettings} from '../apps/web/lib/catalog/ajes-settings';
import {reserveAjesRequest} from '../apps/web/lib/catalog/ajes-quota';
import {assertCollectionEnabled,clearCollectionControlsCache,COLLECTION_CONTROLS_KEY,CollectionDisabledError} from '../apps/web/lib/catalog/collection-controls';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema';
import {getJsonStorage} from '../apps/web/lib/data';

const configKey='integrations/ajes/config.json',quotaKey='catalog/operations/ajes-quota-stats.json';
const ip='203.0.113.25',query={table:'stats' as const,pageSize:1};
const row={ID:'critical-read-fixture',MARKA_NAME:'TOYOTA',MODEL_NAME:'TEST',YEAR:'2023',AUCTION_TYPE:'2',STATUS:'Sold',FINISH:'935000',PW:'150'};
const timeout=(path:string,method='GET',reason='response_timeout')=>new Error(`object_storage_${method}_unreachable:object_storage_${reason}:path=${path}:bytes=0`);

// Real control/configuration/quota callbacks, with only their storage and AJ
// transport replaced. A failed collection read must release its real pending
// promise; a second callback must obtain and validate a new storage response.
function fixture(t:TestContext){
 const previousSecret=process.env.AUTH_SECRET,previousPassword=process.env.AJES_API_PASSWORD;
 process.env.AUTH_SECRET='critical-read-fixture-key';delete process.env.AJES_API_PASSWORD;
 clearCollectionControlsCache();
 t.after(()=>{
  clearCollectionControlsCache();
  if(previousSecret===undefined)delete process.env.AUTH_SECRET;else process.env.AUTH_SECRET=previousSecret;
  if(previousPassword===undefined)delete process.env.AJES_API_PASSWORD;else process.env.AJES_API_PASSWORD=previousPassword;
 });
 const controls=defaultCollectionControls();controls.sources.ajes_japan_feed.enabled=true;
 const iv=Buffer.alloc(12,1),key=createHash('sha256').update('ajes:'+process.env.AUTH_SECRET).digest();
 const cipher=createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([cipher.update('fixture-password','utf8'),cipher.final()]);
 const config={encryptedPassword:[iv,cipher.getAuthTag(),body].map(value=>value.toString('base64')).join('.')};
 const storage=getJsonStorage(),reads:string[]=[],writes:{path:string;value:any;condition:any}[]=[],urls:URL[]=[];
 let controlChecks=0,passwordChecks=0;
 const hooks={
  read:async(path:string):Promise<any>=>{
   if(path===COLLECTION_CONTROLS_KEY)return {found:true,value:controls,etag:'controls-v1'};
   if(path===configKey)return {found:true,value:config,etag:'config-v1'};
   if(path===quotaKey)return {found:true,value:{buckets:{}},etag:'quota-v1'};
   assert.fail('unexpected storage read');
  },
  write:async()=>{},
  fetch:async()=>new Response(JSON.stringify([row])),
 };
 t.mock.method(storage,'readJsonWithMeta',async(path:string)=>{reads.push(path);return hooks.read(path);});
 t.mock.method(storage,'writeJson',async(path:string,value:any,condition:any)=>{
  writes.push({path,value,condition});
  assert.equal(path,quotaKey,'control/config recovery must never write settings');
  assert.deepEqual(condition,{ifMatch:'quota-v1'},'quota retains its exact existing CAS');
  await hooks.write();
 });
 const client=createAjesClient({
  assertEnabled:async()=>{controlChecks++;await assertCollectionEnabled('ajes_japan_feed');},
  password:async()=>{passwordChecks++;return ajesPassword();},
  reserve:table=>reserveAjesRequest(storage,table),
  fetcher:async url=>{urls.push(new URL(String(url)));return hooks.fetch();},
 });
 return {client,hooks,controls,reads,writes,urls,get controlChecks(){return controlChecks;},get passwordChecks(){return passwordChecks;}};
}

for(const criticalKey of [COLLECTION_CONTROLS_KEY,configKey])for(const reason of ['response_timeout','read_deadline'])for(const method of ['GET','HEAD']){
 test(`completed ${method} ${reason} retries only the critical ${criticalKey} read and then performs one ordinary AJ request`,async t=>{
  const f=fixture(t),read=f.hooks.read;let criticalReads=0;
  f.hooks.read=async path=>{if(path===criticalKey&&++criticalReads===1)throw timeout(path,method,reason);return read(path);};
  const result=await f.client.read(query,ip);
  assert.equal(result.items[0].id,row.ID);assert.equal(result.stale,false);
  assert.equal(criticalReads,2,'retry executes a fresh storage operation, not a rejected pending promise');
  assert.equal(f.reads.filter(path=>path===criticalKey).length,2);
  assert.equal(f.reads.filter(path=>path===quotaKey).length,1);assert.equal(f.writes.length,1);assert.equal(f.urls.length,1);
  assert.equal(f.urls[0].searchParams.get('ip'),ip);assert.equal(f.urls[0].searchParams.get('code'),'fixture-password');
  assert.deepEqual(Object.values(f.writes[0].value.buckets),[1]);
 });
}

test('fresh disabled or malformed controls after a timeout refuse access without defaulting or supplier/quota work',async t=>{
 for(const next of ['disabled','malformed'])await t.test(next,async t=>{
  const f=fixture(t),read=f.hooks.read;let attempts=0;
  f.hooks.read=async path=>{
   if(path===COLLECTION_CONTROLS_KEY){if(++attempts===1)throw timeout(path);if(next==='malformed')return {found:true,value:{version:1},etag:'bad'};f.controls.sources.ajes_japan_feed.enabled=false;}
   return read(path);
  };
  await assert.rejects(f.client.read(query,ip),next==='disabled'?CollectionDisabledError:/invalid_collection_controls/);
  assert.equal(attempts,2);assert.equal(f.passwordChecks,0);assert.equal(f.writes.length,0);assert.equal(f.urls.length,0);
 });
});

test('fresh absent or undecryptable configuration after a timeout cannot reuse credentials or call the supplier',async t=>{
 for(const next of ['absent','malformed'])await t.test(next,async t=>{
  const f=fixture(t),read=f.hooks.read;let attempts=0;
  f.hooks.read=async path=>{
   if(path===configKey){if(++attempts===1)throw timeout(path);return {found:true,value:next==='absent'?null:{encryptedPassword:'bad'},etag:'config-v2'};}
   return read(path);
  };
  await assert.rejects(f.client.read(query,ip),next==='absent'?(error:any)=>error instanceof AjesUnavailable&&error.reason==='not_configured':/ajes_configuration_unavailable/);
  assert.equal(attempts,2);assert.equal(f.passwordChecks,2);assert.equal(f.writes.length,0);assert.equal(f.urls.length,0);
 });
});

for(const criticalKey of [COLLECTION_CONTROLS_KEY,configKey]){
 test(`repeated ${criticalKey} timeout stops after two callback operations and preserves the final error`,async t=>{
  const f=fixture(t),read=f.hooks.read,first=timeout(criticalKey),last=timeout(criticalKey,'HEAD','read_deadline');let attempts=0;
  f.hooks.read=async path=>{if(path===criticalKey)throw ++attempts===1?first:last;return read(path);};
  await assert.rejects(f.client.read(query,ip),error=>error===last);
  assert.equal(attempts,2);assert.equal(f.writes.length,0);assert.equal(f.urls.length,0);
 });
}

test('a non-timeout refusal from the second read preserves its identity and is never retried again',async t=>{
 const f=fixture(t),read=f.hooks.read,refusal=new Error('object_storage_GET_403:AccessDenied:fixture');let attempts=0;
 f.hooks.read=async path=>{if(path===configKey)throw ++attempts===1?timeout(path):refusal;return read(path);};
 await assert.rejects(f.client.read(query,ip),error=>error===refusal);
 assert.equal(attempts,2);assert.equal(f.passwordChecks,2);assert.equal(f.writes.length,0);assert.equal(f.urls.length,0);
});

test('access refusals, invalid data, writes and unrelated timeouts are not retryable critical read errors',async t=>{
 const failures=[
  new Error('object_storage_GET_403:AccessDenied:fixture'),new Error('object_storage_GET_unreachable:object_storage_GET_429'),new Error('object_storage_GET_unreachable:fetch failed'),
  timeout(configKey,'PUT'),new Error('object_storage_response_timeout'),new Error('request_timeout'),
  new Error('object_storage_GET_unreachable:object_storage_response_timeout_extra'),
  new Error('object_storage_GET_unreachable:object_storage_response_timeout:path=fixture:bytes=1'),
  new SyntaxError('Unexpected end of JSON input'),new Error('ajes_configuration_unavailable'),
 ];
 for(const failure of failures)await t.test(failure.message,async t=>{
  const f=fixture(t),read=f.hooks.read;let attempts=0;
  f.hooks.read=async path=>{if(path===configKey){attempts++;throw failure;}return read(path);};
  await assert.rejects(f.client.read(query,ip),error=>error===failure);
  assert.equal(attempts,1);assert.equal(f.writes.length,0);assert.equal(f.urls.length,0);
 });
});

test('authority recheck after prepared storage work retries its read and honours the newly disabled source',async()=>{
 let checks=0,passwords=0,prepared=0,reserves=0,requests=0;
 const disabled=new CollectionDisabledError('ajes_japan_feed');
 const client=createAjesClient({password:()=>{passwords++;return 'fixture-password';},
  assertEnabled:async()=>{checks++;if(checks===2)throw timeout(COLLECTION_CONTROLS_KEY);if(checks===3)throw disabled;},
  readQuery:async()=>{prepared++;return null;},reserve:async()=>{reserves++;},fetcher:async()=>{requests++;return new Response(JSON.stringify([row]));},
 });
 await assert.rejects(client.read(query,ip),error=>error===disabled);
 assert.equal(checks,3);assert.equal(passwords,1);assert.ok(prepared>0);assert.equal(reserves,0);assert.equal(requests,0);
});

test('recovery after one supplier refusal cannot return a saved page when the fresh authority recheck disables access',async()=>{
 let checks=0,reserves=0,requests=0;
 const saved={schemaVersion:2,items:[{id:row.ID,table:'stats'}],page:1,pageSize:1,received:1,observedAt:new Date(Date.now()-31*60_000).toISOString()};
 const disabled=new CollectionDisabledError('ajes_japan_feed');
 const client=createAjesClient({password:()=> 'fixture-password',assertEnabled:async()=>{
  checks++;if(checks===3)throw timeout(COLLECTION_CONTROLS_KEY);if(checks===4)throw disabled;
 },readQuery:async()=>saved,reserve:async()=>{reserves++;},fetcher:async()=>{requests++;return new Response('bot2 fixture');}});
 await assert.rejects(client.read(query,ip),error=>error===disabled);
 assert.equal(checks,4);assert.equal(reserves,1);assert.equal(requests,1);
});

test('quota read/write failures and supplier failures never replay the quota transaction or supplier request',async t=>{
 for(const phase of ['quota_read','quota_write','supplier'])await t.test(phase,async t=>{
  const f=fixture(t),read=f.hooks.read;
  if(phase==='quota_read')f.hooks.read=async path=>{if(path===quotaKey)throw timeout(path);return read(path);};
  if(phase==='quota_write')f.hooks.write=async()=>{throw timeout(quotaKey,'PUT');};
  if(phase==='supplier')f.hooks.fetch=async()=>{throw timeout('fixture');};
  await assert.rejects(f.client.read(query,ip),(error:any)=>error instanceof AjesUnavailable&&error.reason==='request_failed');
  assert.equal(f.reads.filter(path=>path===quotaKey).length,1);
  assert.equal(f.writes.length,phase==='quota_read'?0:1);assert.equal(f.urls.length,phase==='supplier'?1:0);
 });
});

test('AWD search and append each reuse one configuration read across several 48-row source batches',async t=>{
 const f=fixture(t);
 f.hooks.fetch=async()=>{
  const sql=f.urls.at(-1)!.searchParams.get('sql')!;
  const offset=Number(/limit (\d+),48$/.exec(sql)?.[1]);
  assert.ok(Number.isInteger(offset));
  return Response.json(Array.from({length:48},(_,i)=>({...row,ID:'test-'+(offset+i),PRIV:i<10?'4WD':'FF'})));
 };
 // Exercise the actual GET branch with real continuation, credentials, client
 // and quota. Only the catalog projection and framework adapters are local.
 const bindings={
  selectedCatalogMarkets:()=>['japan'],usesAjesMarket:async()=>true,japanCatalogSearchParams,withAjesPageSettings,
  NextResponse:{json:(body:unknown,init:ResponseInit)=>Response.json(body,init)},ajesErrorResponse:(error:unknown)=>{throw error;},
  readAjesCatalogPage:(params:Record<string,string>,_measure:unknown,options:{includeCount:boolean})=>{
   assert.equal(options.includeCount,false);
   return readFilteredAjesPage<{id:string}>({
    page:Number(params.page||1),pageSize:24,sourcePageSize:48,after:params.after,cursorKey:params.drive,
    itemKey:v=>v.id,fillRequestedPage:true,read:async page=>{
     const result=await f.client.read({table:'stats',page,pageSize:48,drive:params.drive},ip);
     return {...result,items:result.items.filter((item:any)=>item.sourceDrive==='4WD').map(({id}:any)=>({id}))};
    },
   });
  },
 };
 const route=readFileSync(new URL('../apps/web/app/(public)/api/catalog/search/route.ts',import.meta.url),'utf8');
 const source=stripTypeScriptTypes(route.slice(route.indexOf('export async function GET(')).replace(/^export /,''),{mode:'transform'});
 const get=new Function(...Object.keys(bindings),source+'\nreturn GET;')(...Object.values(bindings));
 const request=async(page:number,after?:string)=>{
  const params=new URLSearchParams({market:'japan',drive:'awd',city:'Новокузнецк',page:String(page),...(after?{after}:{})});
  const response=await get(new Request('https://catalog.invalid/api/catalog/search?'+params));
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.items.length,24);assert.equal(result.reads,3);
  assert.doesNotMatch(JSON.stringify(result),/fixture-password|encryptedPassword|config\.json/);
  return result;
 };
 const configReads=()=>f.reads.filter(key=>key===configKey).length;
 const first=await request(1);
 assert.equal(configReads(),1);assert.equal(f.passwordChecks,3);assert.equal(f.urls.length,3);
 const second=await request(2,first.nextCursor);
 assert.equal(configReads(),2);assert.equal(f.passwordChecks,6);
 assert.deepEqual(first.items.concat(second.items).map((v:any)=>v.id),
  Array.from({length:48},(_,i)=>'test-'+(Math.floor(i/10)*48+i%10)));
 assert.equal(f.urls.length,5);assert.equal(f.writes.length,5);
 assert.equal(f.reads.filter(key=>key===quotaKey).length,5);
 assert.equal(f.controlChecks,11); // six requests, plus five admissions on cache misses
 assert.ok(f.urls.every(url=>url.searchParams.get('ip')===ip&&url.searchParams.get('code')==='fixture-password'));
 // Warm pages still check identity and configuration, once per user action.
 await request(1);assert.equal(configReads(),3);assert.equal(f.controlChecks,14);
 assert.equal(f.urls.length,5);assert.equal(f.writes.length,5);
});

test('page settings cannot cross concurrent calls, a failed read, or a closed API scope',async t=>{
 const f=fixture(t),read=f.hooks.read;
 let reads=0;
 f.hooks.read=async key=>{if(key===configKey&&++reads===1)throw timeout(key);return read(key);};
 let delayed!:Promise<string|undefined>,resume!:()=>void;
 const ready=new Promise<void>(resolve=>{resume=resolve;});
 await withAjesPageSettings(async()=>{
  await f.client.read(query,ip);
  assert.equal(await ajesPassword(),'fixture-password');
  delayed=ready.then(()=>ajesPassword());
 });
 assert.equal(reads,2);assert.equal(f.urls.length,1);
 resume();assert.equal(await delayed,'fixture-password');assert.equal(reads,3);
 await Promise.all([1,2].map(()=>withAjesPageSettings(async()=>{
  const a=ajesPassword();assert.strictEqual(ajesPassword(),a);
  await a;assert.strictEqual(ajesPassword(),a);
 })));
 assert.equal(reads,5);
 await withAjesPageSettings(async()=>{
  await f.client.read(query,ip);
  f.controls.sources.ajes_japan_feed.enabled=false;
  clearCollectionControlsCache();
  await assert.rejects(f.client.read(query,ip),CollectionDisabledError);
 });
 assert.equal(f.urls.length,1);assert.equal(f.writes.length,1);
});
