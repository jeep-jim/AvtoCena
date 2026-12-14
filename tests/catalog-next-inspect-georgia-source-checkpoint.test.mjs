import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGET,KEYS,projectCheckpoint,checkpointReadFence,inspectCheckpoint} from '../scripts/catalog-next/inspect-georgia-source-checkpoint.mjs';
import {preservingFixture} from './helpers/georgia-preserving-source-fixture.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';

const json=value=>Buffer.from(JSON.stringify(value)+'\n'),clock=()=>Date.parse('2026-12-14T14:00:00.000Z');
const BUCKET='https://s3.regru.cloud/avtocena-staging-8120751',PREFIX='/avtocena-staging-8120751/migration-staging/full-20261011/';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'test-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'never-publish-test-secret'};
const acl='<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
async function fixture(){const f=await preservingFixture({owner:TARGET,autoOwner:TARGET});
 await assembleGeorgiaProviderPreservingSource(f.args);return KEYS.map(key=>f.storage.objects.get(key)??f.provider.objects.get(key));}

test('real synthetic capture and assembly metadata remain bound without claiming raw replay or fresh MyAuto',async()=>{
 const bytes=await fixture(),result=projectCheckpoint(bytes,{now:clock()});
 assert.equal(result.metadataVerified,true);assert.equal(result.rawReplayVerified,false);assert.equal(result.sourceCount,2);
 assert.equal(result.marketCoverageComplete,false);assert.equal(result.publicationAuthority,false);
 assert.equal(result.sourceCoverage[1].status,'retained_previous');
 assert.equal(result.sourceCoverage[1].sourceObservedAt,'2026-10-15T00:00:00.000Z');
 assert.doesNotMatch(JSON.stringify(result),/sourceRoot|key|rawRows|captureNonce|https:|\.json|retainedRows|owner/);
});

test('changed identity, invocation bytes, source hash, chronology and invented completeness cannot become a checkpoint',async()=>{
 const original=await fixture();
 for(const [index,mutate]of [[1,v=>v.identity.runId='49158843911'],[0,v=>v.captureNonce='changed'],
  [3,v=>v.sourceObservedAt='2027-01-01T00:00:00.000Z'],[1,v=>v.marketCoverageComplete=true],
  [1,v=>v.autoPapaReference.collectionSha256='a'.repeat(64)]]){
  const changed=original.map(Buffer.from),value=JSON.parse(changed[index]);mutate(value);changed[index]=json(value);
  assert.throws(()=>projectCheckpoint(changed,{now:clock()}));
 }
 const changed=original.map(Buffer.from);changed[0]=Buffer.concat([changed[0],Buffer.from(' ')]);
 assert.throws(()=>projectCheckpoint(changed,{now:clock()}),/canonical/);
});

test('storage reader reaches only ten fixed GETs and emits no private rows, keys or credentials',async()=>{
 const objects=new Map(KEYS.map((key,i)=>[key,i])),bytes=await fixture(),calls=[];
 const fetcher=async(url,init)=>{calls.push({url,method:init.method});assert.equal(init.method,'GET');
  assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');const u=new URL(url);
  if(u.searchParams.has('acl'))return new Response(acl);
  if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  const key=u.pathname.slice(PREFIX.length);assert.ok(objects.has(key));
  return new Response(bytes[objects.get(key)],{headers:{etag:'"private-etag"'}});
 };
 const report=await inspectCheckpoint({environment,fetcher,clock});assert.equal(report.completed,true,JSON.stringify(report));
 assert.equal(report.metadataVerified,true);assert.equal(report.requests.gets,10);assert.equal(calls.length,10);
 assert.doesNotMatch(JSON.stringify(report),/never-publish|private-etag|https:|catalog\/|captureNonce|retainedRows|originalKey/);
});

test('read fence refuses mutations, list, foreign paths and repeated reads before network access',async()=>{
 let calls=0;const init={method:'GET',redirect:'error'};
 for(const [url,options]of [[BUCKET+'?acl=',{...init,method:'PUT'}],[BUCKET+'?list-type=2',init],
  [BUCKET+'/other?acl=',init],[BUCKET+'?acl=',{...init,body:'data'}]]){
  const fence=checkpointReadFence(async()=>{calls++;return new Response(acl);},{clock});
  await assert.rejects(fence.fetch(url,options),/read_scope/);
 }
 assert.equal(calls,0);
 const fence=checkpointReadFence(async()=>{calls++;return new Response(acl);},{clock});
 await fence.fetch(BUCKET+'?acl=',init);await assert.rejects(fence.fetch(BUCKET+'?acl=',init),/read_scope/);
 assert.equal(calls,1);
});
