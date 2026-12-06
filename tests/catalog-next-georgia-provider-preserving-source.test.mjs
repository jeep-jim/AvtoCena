import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {georgiaProviderPreservingDescriptor} from '../scripts/catalog-next/georgia-provider-preserving-schema.mjs';
import {assembleGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingPreparationSource,
 openGeorgiaProviderPreservingBaseline,enumerateGeorgiaProviderPreservingObjects} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingFixture as setup,preservingMemory as memory,preservingOpenArgs as openArgs,preservingFixtureDate as at,retainedFixtureDate as old}
 from './helpers/georgia-preserving-source-fixture.mjs';
const AUTO='autopapa_georgia_open',MY='myauto_georgia_list',hash=value=>createHash('sha256').update(value).digest('hex');
test('real complete AutoPapa archive plus published MyAuto yields a replayed honest v2 aggregate',async()=>{
 const f=await setup(),source=await assembleGeorgiaProviderPreservingSource(f.args);
 assert.equal(source.version,2);assert.equal(source.assemblyComplete,true);assert.equal(source.captureComplete,false);assert.equal(source.marketCoverageComplete,false);
 assert.equal(source.sourceCount,2);assert.equal(source.providers[0].status,'captured_complete');assert.equal(source.providers[1].status,'retained_previous');
 assert.equal(source.providers[1].pageCount,null);assert.equal(source.providers[1].sourceObservedAt,old);assert.equal(source.sourceObservedAt,at);
 assert.equal(source.providerReferences.length,1);assert.equal(source.retainedBaseline.rowCount,1);
 assert.deepEqual(await openGeorgiaProviderPreservingSource(openArgs(f,source)),source);assert.equal(f.requests(),1);
 const restored=await openGeorgiaProviderPreservingBaseline(openArgs(f,source));assert.deepEqual(restored.retainedRows,[f.original]);
 assert.equal(restored.summary.checkedAt,at);assert.deepEqual(restored.objects.map(row=>row.bytes),f.baseline.objects.map(row=>row.bytes));
 const inventory=await enumerateGeorgiaProviderPreservingObjects(openArgs(f,source));assert.equal(inventory.marketCoverageComplete,false);
 assert.equal(inventory.objectCount,f.storage.objects.size+f.provider.objects.size);assert.equal(inventory.deletionAuthority,false);
});
test('normalization preserves retained facts/dates/prices exactly while accounting for every fresh and retained ID',async()=>{
 const f=await setup(),source=await assembleGeorgiaProviderPreservingSource(f.args);
 const opened=await openGeorgiaProviderPreservingPreparationSource(openArgs(f,source));assert.equal(opened.sourceOfferIds.length,2);
 const normalized=await opened.normalize(null);assert.throws(()=>normalized.getCompletion(),/not_exhausted/);
 const rows=[];for await(const row of normalized.rows)rows.push(row);
 assert.deepEqual(rows[1].offer,f.original);assert.equal(rows[1].rawRef.kind,'georgia-retained-published-row-v1');
 assert.equal(rows[0].rawRef.providerCollectionSha256,f.saved.collection.sha256);assert.equal(rows[0].rawRef.collectionSha256,source.collection.sha256);
 assert.equal(normalized.getCompletion().rows,2);assert.equal(normalized.getCompletion().retainedRows,1);
 assert.deepEqual(normalized.getCompletion().providers,{[AUTO]:1,[MY]:1});assert.equal(f.requests(),1);
 await assert.rejects(opened.normalize(null),/normalization_consumed/);
});
test('confirmed empty published MyAuto is explicit and a missing published manifest is not silently empty',async()=>{
 const empty=await setup({retained:false}),source=await assembleGeorgiaProviderPreservingSource(empty.args);
 assert.equal(source.retainedBaseline.availability,'published_provider_empty');assert.equal(source.sourceCount,1);
 assert.equal(source.retainedBaseline.retainedRowsSha256,hash('[]'));assert.equal(source.retainedBaseline.sourceObservedAt,null);
 const missing=await setup({publicManifest:false});await assert.rejects(assembleGeorgiaProviderPreservingSource(missing.args),/published_baseline_unavailable/);
 assert.equal(missing.storage.objects.size,0);
});
test('unknown original provider observation is kept null and never replaced with fresh AutoPapa date',async()=>{
 const f=await setup({unknownDate:true}),source=await assembleGeorgiaProviderPreservingSource(f.args);
 assert.equal(source.providers[1].sourceObservedAt,null);assert.equal(source.providers[1].snapshotUpdatedAt,old);
 const reopened=await openGeorgiaProviderPreservingSource(openArgs(f,source));assert.equal(reopened.retainedBaseline.sourceObservedAt,null);
});
test('tampered saved baseline or genuine provider bytes reject complete replay',async()=>{
 for(const target of ['retained','provider']){const f=await setup(),source=await assembleGeorgiaProviderPreservingSource(f.args);
  const storage=target==='retained'?f.storage:f.provider,key=[...storage.objects.keys()].find(key=>key.includes('/raw/'));
  storage.objects.set(key,Buffer.from('tampered'));await assert.rejects(openGeorgiaProviderPreservingSource(openArgs(f,source)));
 }
});
test('closed schema rejects pretending retained data is freshly complete, malformed reference and forged zero coverage',async()=>{
 const f=await setup(),source=await assembleGeorgiaProviderPreservingSource(f.args);
 for(const mutate of [v=>{v.captureComplete=true;},v=>{v.marketCoverageComplete=true;},v=>{v.providers[1].status='captured_complete';},
  v=>{v.providers[1].sourceObservedAt=at;},v=>{v.retainedBaseline.rowCount=0;},v=>{v.providerReferences.push(v.providerReferences[0]);},
  v=>{v.retainedBaseline.retainedRowsSha256='f'.repeat(64);},v=>{v.providers[0].paginationProof.terminalPagerProven=false;}]){
  const bad=structuredClone(source);mutate(bad);assert.throws(()=>georgiaProviderPreservingDescriptor(bad),/^Error: georgia_preserving_/);
 }
});
test('a second update can carry the already archived baseline without new legacy/MyAuto reads',async()=>{
 const f=await setup(),first=await assembleGeorgiaProviderPreservingSource(f.args),retained=await openGeorgiaProviderPreservingBaseline(openArgs(f,first));
 const identity={runId:'103',attempt:'1',revision:'c'.repeat(40)},storage=memory(parserSourceRoot('georgia',identity));
 const second=await assembleGeorgiaProviderPreservingSource({...f.args,identity,storage,retainedCapture:retained});
 assert.deepEqual(second.retainedBaseline,first.retainedBaseline);assert.equal(second.providers[1].baselineSha256,first.providers[1].baselineSha256);
 assert.equal(f.requests(),1);assert.notEqual(second.sourceRoot,first.sourceRoot);
});
test('failed/false native authority prevents any immutable aggregate write',async()=>{
 const f=await setup();await assert.rejects(assembleGeorgiaProviderPreservingSource({...f.args,assertAuthority:async()=>false}),/authority/);
 assert.equal(f.storage.objects.size,0);
});
test('a false or missing private bucket proof cannot be converted into a verified retained baseline',async()=>{
 for(const proof of [false,undefined,{verified:false}]){
  const f=await setup();f.storage.assertPrivateBucket=async()=>proof;
  await assert.rejects(assembleGeorgiaProviderPreservingSource(f.args),/private_bucket/);assert.equal(f.storage.objects.size,0);
 }
});
