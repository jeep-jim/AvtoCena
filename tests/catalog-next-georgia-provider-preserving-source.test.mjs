import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {autoPapaHtml,pageUrl} from './helpers/georgia-saved-source-fixtures.mjs';
import {parseAutoPapaSavedPage,autoPapaSourceUrl} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {collectAutoPapaCycleProviderSource,collectAutoPapaQueueProviderSource,openAutoPapaProviderSource,
 AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {validateGeorgiaHostAutoPapa,GEORGIA_HOST_CYCLE_PROFILE,GEORGIA_HOST_AUTOPAPA_CYCLE_MODE}
 from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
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

const script='<script src="https://example.invalid/local/recaptcha/api.js"></script>';
const listing=(page,last)=>autoPapaHtml({page,last})+' '.repeat(8100)+script;
function empty(page,last){
 const previous='<a href="'+pageUrl(page-1)+'">Back</a>';
 return '<head><title>Search</title>'+script+'</head>'+autoPapaHtml({page,last,rows:[]})
  .replace('<div class="pager">','<div class="pager">'+previous)
  .replace('<body>','<body>No results found');
}
function cycleFixture(pages){
 const identity={runId:'103',attempt:'1',revision:'e'.repeat(40)},storage=memory(parserProviderSourceRoot('georgia',identity,AUTO));
 const calls=[];
 const args={identity,storage,assertAuthority:async()=>true,now:()=>at,pause:async()=>{},request:async(url,options)=>{
  assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');
  const n=calls.length+1;assert.equal(url,autoPapaSourceUrl(n));calls.push(n);
  assert(pages[n-1]);return new Response(pages[n-1],{headers:{'content-type':'text/html'}});
 }};
 return {args,storage,identity,calls};
}
test('a cycle walks verified empty pages through the advertised final page and replays the exact retained bytes',async()=>{
 const f=cycleFixture([listing(1,4),empty(2,4),empty(3,4),empty(4,4)]);
 const saved=await collectAutoPapaCycleProviderSource(f.args),proof=saved.providers[0].paginationProof;
 assert.deepEqual(f.calls,[1,2,3,4]);assert.equal(saved.sourceCount,1);
 assert.equal(proof.scopeSha256,AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256);
 assert.notEqual(proof.scopeSha256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);
 assert.equal(proof.pageCount,4);assert.equal(proof.terminalPage,4);assert.equal(proof.highestAdvertisedPage,4);
 const inventory={version:1,kind:'georgia-autopapa-verified-provider-inventory-v1',identity:f.identity,sourceId:AUTO,
  sourceRoot:f.storage.root,collectionSha256:saved.collection.sha256,sourceCount:1,sourceObservedAt:at,
  pageCount:4,requestCount:4,objectCount:f.storage.objects.size,captureComplete:true,marketCoverageComplete:false,deletionAuthority:false};
 const binding={version:2,workflow:GEORGIA_HOST_CYCLE_PROFILE.workflow,captureMode:GEORGIA_HOST_AUTOPAPA_CYCLE_MODE};
 assert.equal(validateGeorgiaHostAutoPapa(saved,inventory,f.identity,binding).pageCount,4);
 assert.throws(()=>validateGeorgiaHostAutoPapa(saved,inventory,f.identity,{version:1}),/autopapa_proof/);
 const reopen=()=>openAutoPapaProviderSource({...f.args,expectedCollectionSha256:saved.collection.sha256});
 const {pages,...header}=await reopen(),sizes=[];assert.deepEqual(header,saved);
 for await(const page of pages)sizes.push(page.items.length);
 assert.deepEqual(sizes,[1,0,0,0]);assert.deepEqual(f.calls,[1,2,3,4]);
 const receipt=JSON.parse(f.storage.objects.get(f.storage.root+'response-receipts/autopapa-list/4.json'));
 assert.equal(receipt.analysis.pagination.terminal,true);assert.equal(receipt.analysis.pagination.emptyEvidence.lastNonemptyPage,1);
 const retained=await setup(),reference={sourceId:AUTO,identity:f.identity,sourceRoot:f.storage.root,collectionSha256:saved.collection.sha256};
 const openProviderStorage=async ref=>{assert.deepEqual(ref,reference);return f.storage;};
 const source=await assembleGeorgiaProviderPreservingSource({...retained.args,autoPapaReference:reference,openProviderStorage});
 assert.equal(source.sourceCount,2);assert.equal(source.totalPageCount,4);
 assert.equal(source.providers[1].status,'retained_previous');assert.equal(source.providers[1].sourceObservedAt,old);
 assert.equal(source.marketCoverageComplete,false);assert.equal(source.withdrawalAuthority,false);
 const opened=await openGeorgiaProviderPreservingPreparationSource({...openArgs(retained,source),openProviderStorage});
 const normalized=await opened.normalize(null),rows=[];
 for await(const row of normalized.rows)rows.push(row);
 assert.equal(rows.length,2);assert.equal(normalized.getCompletion().rows,2);
 f.storage.objects.set(f.storage.root+'raw/autopapa-list/3.bin',Buffer.from(empty(3,3)));
 await assert.rejects(reopen(),/raw_changed/);
});
test('offers reappearing after an empty page are counted and normalized independently of page count',async()=>{
 const f=cycleFixture([listing(1,3),empty(2,3),listing(3,3)]);
 const saved=await collectAutoPapaCycleProviderSource(f.args);
 assert.equal(saved.sourceCount,2);assert.deepEqual(f.calls,[1,2,3]);
 const archive=await openAutoPapaProviderSource({...f.args,expectedCollectionSha256:saved.collection.sha256});
 assert.deepEqual(archive.canonicalSourceIds,['70001','70003']);
});
test('historical parsing and replay profiles still reject the original response shape',async()=>{
 assert.equal(AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,'d8ec653a19d6df9eaadf76736d1de0c2a588dee8c2ca49653c14772e74526c1e');
 assert.throws(()=>parseAutoPapaSavedPage(Buffer.from(empty(2,2)),autoPapaSourceUrl(2)),/challenge/);
 const f=cycleFixture([listing(1,2),empty(2,2)]);
 await assert.rejects(collectAutoPapaQueueProviderSource(f.args),/challenge/);assert.deepEqual(f.calls,[1,2]);
});
test('no early termination, activity after a refusal, or sealing an unproven empty page',async()=>{
 const first=listing(1,3),second=empty(2,3);
 const denied=[
  [autoPapaHtml({last:1,rows:[]})],
  [first,empty(2,2)],
  [first,second.replace(pageUrl(3),pageUrl(4))],
  [first,second.replace('rel="next"','rel="alternate"')],
  [first,second.replace('class="active">2','class="active">1')],
  [first,second.replaceAll(pageUrl(1),pageUrl(2))],
  [first,second.replace('No results found','Unrecognized content')],
  [first,second.replace('example.invalid','other.invalid')],
  [first,second.replace(script,'<script src="https://example.invalid/captcha"></script>')],
  [first,second.replace('Search','Access denied')],
  [first,second+'<iframe src="https://example.invalid/"></iframe>'],
  [first,second+'<form><input name="captcha"></form>'],
  [first,second+'<article>unknown result shape</article>'],
  [first,second+'<div>Verify you are human</div>'],
  [first,second+' '.repeat(9000)+'<p>Request blocked</p>'],
  [first,second.replace('No results found','No results found captcha')],
  [first,second.replace('Search','Just a moment')],
 ];
 for(const input of denied){
  const f=cycleFixture(input);await assert.rejects(collectAutoPapaCycleProviderSource(f.args),/georgia_autopapa_html_/);
  assert.equal(f.calls.length,input.length);assert(!f.storage.objects.has(f.storage.root+'collection.json'));
 }
});

function fullListing(last=4){
 const rows=Array.from({length:10},(_,i)=>({id:String(73100+i),year:2020,price:10000}));
 return autoPapaHtml({page:1,last,rows})+' '.repeat(8100)+script;
}
function shortListing(page,last,count=1){
 const rows=Array.from({length:count},(_,i)=>({id:String(73200+page*10+i),year:2021,price:8000}));
 return '<head><title>Search</title>'+script+'</head>'+autoPapaHtml({page,last,rows})
  .replace('<div class="pager">','<div class="pager"><a href="'+pageUrl(page-1)+'">Previous</a>');
}
test('verified short AutoPapa pages preserve every row and keep walking the observed pager through the tail',async()=>{
 for(const input of [
  [fullListing(),shortListing(2,4),empty(3,4),empty(4,4)],
  [fullListing(),shortListing(2,4),shortListing(3,4),empty(4,4)],
  [fullListing(),empty(2,4),shortListing(3,4),shortListing(4,4)],
  [fullListing(2),shortListing(2,2,9)],
 ]){
  const expected=input.map(text=>(text.match(/<article /g)??[]).length);
  const f=cycleFixture(input),saved=await collectAutoPapaCycleProviderSource(f.args);
  assert.deepEqual(f.calls,input.map((_,i)=>i+1));
  assert.equal(saved.sourceCount,expected.reduce((a,b)=>a+b));
  const proof=saved.providers[0].paginationProof;
  assert.equal(proof.terminalPage,input.length);assert.equal(proof.highestAdvertisedPage,input.length);
  assert.equal(proof.scopeSha256,AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256);
  const restored=await openAutoPapaProviderSource({...f.args,expectedCollectionSha256:saved.collection.sha256});
  const lengths=[];for await(const page of restored.pages)lengths.push(page.items.length);
  assert.deepEqual(lengths,expected);
  const n=expected.findIndex(x=>x>0&&x<10)+1;
  const receipt=JSON.parse(f.storage.objects.get(f.storage.root+'response-receipts/autopapa-list/'+n+'.json'));
  const evidence=receipt.analysis.pagination.shortListingEvidence;
  assert.equal(evidence.previousPage,n-1);assert.equal(evidence.priorMaxRows,10);
  assert.equal(receipt.analysis.diagnostics.unknownCardBoundaries,0);
 }
});
test('only a complete, adjacent, unambiguous short article list may reference the same library',async()=>{
 const first=fullListing(),second=shortListing(2,4);
 for(const invalid of [
  shortListing(2,4,10),shortListing(2,4,11),shortListing(2,2),second.replace('example.invalid','other.invalid'),
  second.replaceAll('article','section'),second.replace('Search','Access denied'),
  second.replace(script,script+script),second.replace(script,'captcha'),
  second.replace('rel="next"','rel="alternate"'),second.replace('class="active">2','class="active">1'),
  second.replaceAll(pageUrl(1),pageUrl(3)),
  second.replace('Search','Just a moment'),second+'<article>Unknown listing</article>',
  second+'<iframe></iframe>',second+'<form><input name="captcha"></form>',
  second+' '.repeat(9000)+'<div>Verify you are human</div>',
  second+'<a href="/en/usd/toyota/camry/99001">Extra</a>',
 ]){
  const f=cycleFixture([first,invalid]);
  await assert.rejects(collectAutoPapaCycleProviderSource(f.args),/georgia_autopapa_html_/);
  assert.deepEqual(f.calls,[1,2]);assert(!f.storage.objects.has(f.storage.root+'collection.json'));
 }
});

test('a shrinking listing follows the previously linked last page and requires exact replay',async()=>{
 const f=cycleFixture([listing(1,3),listing(2,2),empty(3,3)]);
 const saved=await collectAutoPapaCycleProviderSource(f.args);
 assert.deepEqual(f.calls,[1,2,3]);
 assert.equal(saved.providers[0].paginationProof.terminalPage,3);
 const restored=await openAutoPapaProviderSource({...f.args,expectedCollectionSha256:saved.collection.sha256});
 const pages=[];for await(const page of restored.pages)pages.push(page.items.length);
 assert.deepEqual(pages,[1,1,0]);
 for(const bad of [listing(2,2),empty(3,3).replace('No results found','Access denied')]){
  const rejected=cycleFixture([listing(1,3),listing(2,2),bad]);
  await assert.rejects(collectAutoPapaCycleProviderSource(rejected.args));
  assert.deepEqual(rejected.calls,[1,2,3]);
 }
 const gap=cycleFixture([listing(1,4),listing(2,2)]);
 await assert.rejects(collectAutoPapaCycleProviderSource(gap.args),/terminal_before_advertised_page/);
 assert.deepEqual(gap.calls,[1,2]);
});
