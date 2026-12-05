import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {analyzeGeorgiaHtml,readSavedGeorgiaAnalysis} from '../scripts/catalog-next/georgia-saved-source-analysis.mjs';
import {GEORGIA_OBSERVATION_SOURCES,georgiaObservationRoot,collectGeorgiaSourceObservations} from '../scripts/catalog-next/georgia-source-observation.mjs';
import {parseAutoPapaGeorgiaListing,autoPapaListingPagination} from '../apps/web/lib/catalog/autopapa-georgia-source.ts';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),auto=GEORGIA_OBSERVATION_SOURCES[1];
const legacy={parse:parseAutoPapaGeorgiaListing,pagination:autoPapaListingPagination};
const link=page=>{const url=new URL(auto.url);url.searchParams.set('page',String(page));return url.href.replaceAll('&','&amp;');};
const fixture=`<html><body>
<form method="get" action="/en/usd/search"><input name="s[year_from]" value="2015"><select name="order"><option value="date_desc" selected>Newest</option></select>
<input name="PRIVATE_TOKEN_NAME" value="PRIVATE_SECRET"></form>
${[2014,2015,2019,2020,null].map((year,i)=>`<article class="card"><a href="/en/usd/toyota/camry/${987650+i}">Toyota Camry PRIVATE_TITLE</a>
<a href="/en/usd/toyota/camry/${987650+i}"><img src="https://autopapa.ge/PRIVATE_IMAGE.jpg"></a>
<p>$ ${i===0?499:i===1?5000001:10000+i} ${year===null?'Unknown':year+' year'} 2.5 l petrol 250 hp</p>
<time datetime="2026-12-05T10:00:00Z">PRIVATE_DATE</time></article>`).join('')}
<nav class="pagination"><span class="active">1</span><a rel="next" href="${link(2)}">Next</a><a href="${link(1472)}">1472</a></nav>
<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[{"name":"PRIVATE_BREADCRUMB"}]}</script>
<script type="application/json">{"private":"PRIVATE_SCRIPT","products":[{"@type":"Car","vehicleModelDate":"2020","offers":{"@type":"Offer","price":"25000","priceCurrency":"USD"},"datePublished":"2026-12-04"}],"currentPage":1,"totalPages":1472,"totalCount":14720}</script>
</body></html>`;
const analyze=(markup=fixture,changes={})=>analyzeGeorgiaHtml({sourceId:auto.sourceId,url:auto.url,httpStatus:200,
  contentType:'text/html',bytes:Buffer.from(markup),legacy,...changes});

test('aggregate analyzer retains all canonical card candidates across 2014/2015/2019/2020/unknown and legacy price limits',()=>{
  const value=analyze(),e=value.evidence;assert.equal(value.status,'listing_structure_observed');
  assert.equal(e.canonicalIds,5);assert.equal(e.canonicalAnchors,10);assert.equal(e.cardCandidates.count,5);
  assert.deepEqual(e.cardCandidates.yearBins,{before2015:1,from2015:3,unknown:1,conflicting:0});
  assert.equal(e.cardCandidates.priceCandidates.minimum,499);assert.equal(e.cardCandidates.priceCandidates.maximum,5000001);
  assert.equal(e.cardCandidates.photoElementCards,5);assert.equal(e.cardCandidates.engineUnitCards,5);assert.equal(e.cardCandidates.powerUnitCards,5);
  const actualLegacy=legacy.parse(fixture,auto.url);
  assert.equal(e.cardCandidates.datetimeCards,5);assert.equal(e.legacyComparison.parsedRows,actualLegacy.length);
  assert.equal(e.legacyComparison.canonicalIdsAbsentFromLegacy,5-new Set(actualLegacy.map(row=>row.id)).size);
  assert.equal(e.legacyComparison.pagination,null);
  assert.equal(value.sourceCompleteness,false);assert.equal(value.withdrawalAuthority,false);
  assert.doesNotMatch(JSON.stringify(value),/PRIVATE_|98765\d/);
});
test('legacy 2020 or 2015 admission never changes the raw five-card analysis or falsely claims a new legacy year policy',()=>{
  for(const minimum of [2020,2015]) {
    const rows=[2014,2015,2019,2020].map((year,index)=>({id:String(987650+index),year})).filter(row=>row.year>=minimum);
    const value=analyze(fixture,{legacy:{parse:()=>rows,pagination:()=>null}});
    assert.equal(value.evidence.canonicalIds,5);assert.deepEqual(value.evidence.cardCandidates.yearBins,{before2015:1,from2015:3,unknown:1,conflicting:0});
    assert.equal(value.evidence.legacyComparison.parsedRows,minimum===2020?1:3);
    assert.equal(value.evidence.legacyComparison.years.minimum,minimum);
    assert.equal(value.evidence.legacyComparison.canonicalIdsAbsentFromLegacy,minimum===2020?4:2);
  }
});
test('unrecognized form names including prototype keys cannot read or mutate inherited objects',()=>{
  const before=Object.getOwnPropertyDescriptors(Object.prototype),constructor=Object.getOwnPropertyDescriptors(Object);
  const value=analyze('<form><input name="__proto__" value="2015"><input name="constructor" value="date_desc"><input name="toString" value="2015"></form>');
  assert.equal(value.evidence.forms.unknownNamedControls,3);
  assert.deepEqual(Object.getOwnPropertyDescriptors(Object.prototype),before);
  assert.deepEqual(Object.getOwnPropertyDescriptors(Object),constructor);
  assert.doesNotMatch(JSON.stringify(value),/__proto__|constructor|toString/);
});
test('observed page links and schema numeric candidates do not become invented page totals or terminal proof',()=>{
  const e=analyze().evidence;assert.deepEqual(e.navigation.linkedPages,[2,1472]);assert.equal(e.navigation.explicitRelNextPage,2);
  assert.equal(e.navigation.highestLinkedPage,1472);assert.equal(e.navigation.explicitRelLastPage,null);
  assert.equal(e.navigation.activeNumberCandidate,1);assert.equal(e.navigation.completePageCount,null);assert.equal(e.navigation.completeInventoryTotal,null);
  assert.equal(e.navigation.queryScopeChangedLinks,0);assert.equal(e.structured.numericPaginationFields.totalPages.uniqueValue,1472);
  assert.equal(e.structured.boundToListing,false);assert.equal(e.forms.knownControls['s[year_from]'].value2015Observed,true);
  assert.equal(e.forms.knownControls.order.dateDescendingObserved,true);assert.equal(e.forms.unknownNamedControls,1);
  assert.equal(e.structured.types.Car,1);assert.equal(e.structured.publishedDates.minimum,'2026-12-04T00:00:00.000Z');
});
test('query drift, conflicting current markers and foreign navigation remain explicit, never source completeness',()=>{
  const markup=fixture.replace(link(2),'/en/usd/search?page=2')+'<a rel="last" href="https://foreign.invalid/search?page=88">last</a><span aria-current="page">5</span>';
  const value=analyze(markup);assert.equal(value.evidence.navigation.queryScopeChangedLinks,1);
  assert.equal(value.evidence.navigation.foreignNavigationLinks,1);assert.equal(value.evidence.navigation.activeNumberCandidate,null);
  assert.equal(value.evidence.navigation.activeNumberConflicts,true);assert.equal(value.terminalPageProven,false);
});
test('403, redirect, invalid utf8, challenge and unknown bodies remain unavailable or unknown, never empty complete inventories',()=>{
  for(const [changes,status]of[[{httpStatus:403},'access_refused'],[{httpStatus:301},'redirect_not_followed'],
    [{httpStatus:500},'http_error'],[{contentType:'application/octet-stream'},'unsupported_content_type'],
    [{bytes:Buffer.from([255])},'invalid_utf8']]) {
    const value=analyze(fixture,changes);assert.equal(value.status,status);assert.equal(value.evidence,null);assert.equal(value.sourceCompleteness,false);
  }
  assert.equal(analyze('<html>captcha PRIVATE</html>').status,'challenge_observed');
  assert.equal(analyze('<html>PRIVATE UNKNOWN</html>').status,'listing_structure_unknown');
});

async function savedFixture() {
  const identity={runId:'901',attempt:'1',revision:'a'.repeat(40)},root=georgiaObservationRoot(identity),objects=new Map(),events=[];
  const storage={root,assertPrivateBucket:async()=>events.push('private'),read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
    create:async(key,bytes)=>{assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  let tick=Date.parse('2026-12-05T15:00:00.000Z');
  const saved=await collectGeorgiaSourceObservations({identity,storage,assertAuthority:async()=>true,now:()=>new Date(tick++).toISOString(),
    request:async url=>new Response(url===auto.url?fixture:'PRIVATE_REDIRECT',{status:url===auto.url?200:301,headers:{'content-type':'text/html'}})});
  const row=saved.observations[1],reference={identity,collectionSha256:saved.collection.sha256,
    autopapa:{httpStatus:row.httpStatus,bytes:row.bytes,rawSha256:row.rawSha256,observedAt:row.observedAt}};
  return {storage,objects,events,reference};
}
test('historical analyzer reopens real v1 invocation/receipts/raw before parsing, preserves source time and never writes historical data',async()=>{
  const f=await savedFixture();let parserCalled=0;
  const value=await readSavedGeorgiaAnalysis({...f,legacy:{...legacy,parse:(...args)=>{
    assert.ok(f.events.includes('read:'+f.storage.root+'raw/autopapa-list/1.bin'));parserCalled++;return legacy.parse(...args);
  }}});
  assert.equal(parserCalled,1);assert.equal(value.sourceObservedAt,f.reference.autopapa.observedAt);assert.equal(value.evidence.canonicalIds,5);
  assert.equal(value.collectionReceiptSha256,f.reference.collectionSha256);assert.equal(value.rawSha256,hash(Buffer.from(fixture)));
  assert.equal(f.objects.size,6);assert.doesNotMatch(JSON.stringify(value),/PRIVATE_/);
});
test('tampered collection/raw/receipt or identity never reaches the structural parser',async()=>{
  for(const mode of ['collection','raw','receipt','identity']) {
    const f=await savedFixture();let calls=0;
    const key=f.storage.root+(mode==='collection'?'collection.json':mode==='raw'?'raw/autopapa-list/1.bin':'response-receipts/autopapa-list/1.json');
    if(mode==='identity')f.reference={...f.reference,identity:{...f.reference.identity,runId:'902'}};
    else f.objects.set(key,Buffer.from('PRIVATE_TAMPER'));
    await assert.rejects(readSavedGeorgiaAnalysis({...f,legacy:{...legacy,parse:()=>{calls++;return[];}}}),/georgia_/);
    assert.equal(calls,0);
  }
});
