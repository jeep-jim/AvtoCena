import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {savePrivateChinaGeneration as save} from '../scripts/catalog-next/private-generation.mjs';
import {CHINA_GENERATION_FILES, createPrivateChinaGenerationStorage} from '../scripts/catalog-next/generation-storage.mjs';


const owner = {runId: '1234567', attempt: '1', revision: 'a'.repeat(40)};
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'test-secret'};
const ownerAcl = name => `<AccessControlPolicy><Owner><ID>${name}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${name}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;
const bytes = Buffer.from('complete immutable generation part');
const hash = data => createHash('sha256').update(data).digest('hex');
const transient = code => Object.assign(Error('private upstream exception must not be reported'), {cause: {code}});

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'china-checkpoint-'));
  t.after(() => fs.rm(dir, {recursive:true, force:true}));
  const input = path.join(dir,'input');
  await fs.writeFile(input, bytes);
  const objects = new Map();
  const state = {writes:0, failures:0, checks:0, deny:false, corrupt:false};
  function storage() {
    return createPrivateChinaGenerationStorage({owner, environment,
      retryTransientReads:true, retryTimedOutObjects:true, pause:async()=>{},
      fetcher:async (url, opts) => {
        const u = new URL(url), key = u.pathname;
        if (u.searchParams.has('acl')) return new Response(ownerAcl('owner'));
        if (u.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
        if (opts.method === 'PUT') {
          assert.equal(opts.headers['if-none-match'],'*');
          assert(!objects.has(key),'replayed write');
          objects.set(key,Buffer.from(opts.body)); state.writes++;
          return new Response('');
        }
        if (key.includes('/source.sqlite/')) {
          if (state.deny) return new Response('',{status:403});
          if (state.corrupt) return new Response('damaged');
          if (state.failures>0) {state.failures--; throw transient('ECONNRESET');}
        }
        return new Response(objects.get(key));
      }});
  }
  const run = () => save({owner,storage:storage(),checkpointDirectory:path.join(dir,'parts'),
    files:Object.fromEntries(CHINA_GENERATION_FILES.map(name=>[name,input])),
    binding:{market:'china',generationId:'gen_china_1234567_1',runtimeSha:owner.revision,
      sourceDescriptorSha256:hash(bytes),generationManifestSha256:hash(bytes)},
    assertAuthority:async()=>{state.checks++;if(state.revoke && state.writes===15) throw Error('lease lost');}});
  return {run,state};
}

test('last part survives an exhausted read window without a repeated write',async t=>{
  const {run,state}=await setup(t); state.failures=3;
  const result=await run();
  assert.equal(result.receipt.files.length,15); assert.equal(state.writes,16);
  assert.equal(state.failures,0); assert.equal(result.receipt.published,false);
});

test('reopen checkpoint with fresh storage, verify parts and only create missing receipt',async t=>{
  const {run,state}=await setup(t); state.failures=6;
  await assert.rejects(run,/transport/); assert.equal(state.writes,15);
  await run(); assert.equal(state.writes,16);
  await run(); assert.equal(state.writes,16);
});

test('checkpoint never authorizes a corrupt or denied object',async t=>{
  const {run,state}=await setup(t); state.deny=true;
  await assert.rejects(run,/storage_read/); assert.equal(state.writes,15);
  state.deny=false; state.corrupt=true;
  await assert.rejects(run,/part_readback/); assert.equal(state.writes,15);
});

test('lost authority blocks recovery before receipt',async t=>{
  const {run,state}=await setup(t); state.failures=3; state.revoke=true;
  await assert.rejects(run,/lease lost/); assert.equal(state.writes,15);
});
