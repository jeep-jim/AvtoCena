import test from 'node:test';
import assert from 'node:assert/strict';
import {changeCheckpoint,privateChangeSlots} from '../scripts/catalog-next/china-change-checkpoint.mjs';
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'test-secret'};
const ownerAcl = name => `<AccessControlPolicy><Owner><ID>${name}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${name}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;

const source = {complete:true, receiptSha256:'a'.repeat(64), descriptorSha256:'b'.repeat(64),
  manifest:{market:'china',sourceObservedAt:'2025-01-01T00:00:00.000Z',source:{cursor:1}}};
const when='2025-01-02T00:00:00.000Z';
const page = i => ({result:[{id:i}],meta:{cur_change_id:i,next_change_id:i+1}});
const terminal = i => ({result:[],meta:{cur_change_id:i}});
function validatePage(p,i) {
  assert.equal(p.meta.cur_change_id,i);
  if(!p.result.length)return null;
  assert.equal(p.meta.next_change_id,i+1);
  return i+1;
}
function setup() {
  const slots = new Map(), events=[];
  const storage = {verify:async()=>{},read:async i=>slots.get(i)??null,
    write:async(i,old,bytes)=>{assert.equal(old,slots.get(i)??null);slots.set(i,{bytes});}};
  const start = options => changeCheckpoint({source,storage,checkControl:async()=>{},validatePage,
    onProgress:event=>events.push(event),...options});
  return {slots,events,storage,start};
}
async function collect(c,n,complete=true) {
  const live=[];
  for(let i=1;i<=n;i++){
    const row=await c.read(i);
    if(row)assert.deepEqual(row.payload,page(i));
    else {live.push(i);await c.append(page(i),when);}
  }
  if(complete) {assert.equal(await c.read(n+1),null);await c.append(terminal(n+1),when);}
  return live;
}
test('new worker replays committed prefix, collects tail and always checks supplier end',async()=>{
  const {slots,start}=setup();
  await collect(start(),70,false);assert.equal(slots.size,2);
  const fresh=start();
  assert.deepEqual(await collect(fresh,71),[65,66,67,68,69,70,71]);
  assert.equal(fresh.count(),64);
  assert.deepEqual(await collect(start(),73),[72,73]);
  assert.deepEqual(await collect(start(),73),[]);
});
test('a different accepted receipt requires live data and replaces stale slots',async()=>{
  const {start}=setup();await collect(start(),32);
  const next=()=>start({source:{...source,receiptSha256:'f'.repeat(64)}});
  assert.deepEqual(await collect(next(),2),[1,2]);
  assert.deepEqual(await collect(next(),2),[]);
});
test('corruption or storage refusal disables replay without losing the live stream',async()=>{
  const {slots,events,start}=setup();await collect(start(),3);
  slots.get(0).bytes[0]^=1;
  assert.deepEqual(await collect(start(),3),[1,2,3]);
  assert.equal(events.at(-1).phase,'china_change_cache_bypassed');
  assert.deepEqual(await collect(start({storage:{verify:async()=>{throw Error('refused');}}}),2),[1,2]);
});
test('uncertain write is not retried, loss of control propagates',async()=>{
  const {start,storage}=setup();let puts=0;
  storage.write=async()=>{puts++;throw Error('conflict');};
  await collect(start(),67);assert.equal(puts,1);
  await assert.rejects(collect(start({checkControl:async()=>{throw Error('lease lost');}}),1),/lease lost/);
});
test('private transport restricts path, verifies owner, checks CAS and rejects overwrite races',async()=>{
  const calls=[];let reject=false;
  const storage=privateChangeSlots({environment,fetcher:async(url,o)=>{
    const u=new URL(url);calls.push(o);
    assert.equal(u.host,'s3.regru.cloud');
    if(u.searchParams.has('acl'))return new Response(ownerAcl('owner'));
    if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert(u.pathname.endsWith('/china/change-cache-v1/0.gz'));
    if(o.method==='GET')return new Response('test',{headers:{etag:'"'+ 'a'.repeat(32)+'"'}});
    assert.equal(o.headers['x-amz-acl'],'private');
    return new Response('',{status:reject?412:200});
  }});
  await assert.rejects(storage.read(0));await storage.verify();await assert.rejects(storage.read(512));
  await storage.write(0,null,Buffer.from('test'));assert.equal(calls.at(-1).headers['if-none-match'],'*');
  const old=await storage.read(0);reject=true;
  await assert.rejects(storage.write(0,old,Buffer.from('new')));
  assert.equal(calls.at(-1).headers['if-match'],'a'.repeat(32));
  assert.equal(calls.filter(c=>c.method==='PUT').length,2);
});

test('SQLite refresh after interruption reads only missing changes and a live terminal', async t=>{
  const {refreshChinaSource}=await import('../scripts/catalog-next/refresh-china-source.mjs');
  const fs=await import('node:fs/promises'), os=await import('node:os'), path=await import('node:path');
  const {createHash}=await import('node:crypto');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'delta-recovery-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const sourceId='autohome_used_china_open', {storage}=setup();
  const input={...source,manifest:{...source.manifest,sourceId,kind:'china-refreshed-source-v1',
    source:{cursor:1,snapshotBinding:'d'.repeat(64)}},reconciliation:{sourceRows:1},
    async *offers(){yield {id:createHash('sha256').update(sourceId+':1').digest('hex').slice(0,24),
      market:'china',sourceId,sourceOfferId:'1',year:2020,status:'active',
      operational:{provider:'auto-api.com',detailIdentityVerified:true}};}};
  const calls=[];
  const run=(n,stop)=>refreshChinaSource({source:input,checkpointStorage:storage,
    outputDirectory:path.join(dir,String(n)),checkControl:async()=>true,now:()=>when,
    client:async(endpoint,{change_id:i})=>{
      assert.equal(endpoint,'changes'); calls.push(i);
      if(i===stop)throw Error('simulated interruption');
      if(i===36)return terminal(i);
      return {meta:{cur_change_id:i,next_change_id:i+1},
        result:[{id:i,change_type:'removed',inner_id:String(i+100),created_at:when}]};
    }});
  await assert.rejects(run(1,35));assert.equal(calls.at(-1),35);
  calls.length=0;
  const completed=await run(2);
  assert.deepEqual(calls,[33,34,35,36]);
  assert.equal(completed.manifest.source.cursor,36);
  assert.equal(completed.manifest.supplierLatestVerified,true);
  calls.length=0;
  await assert.rejects(run(3,36));assert.deepEqual(calls,[36]);
});
