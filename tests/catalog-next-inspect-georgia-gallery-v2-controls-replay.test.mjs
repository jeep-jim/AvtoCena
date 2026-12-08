// Saved-format V6 tests; actual79 authority still requires the native V6 result.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {PINS,SELECTED_FILES,MAX_ELAPSED_MS} from '../scripts/catalog-next/inspect-georgia-gallery-unknown.mjs';
import {parseAutoPapaSavedGallery} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {parseAutoPapaSavedGalleryV2} from '../scripts/catalog-next/georgia-autopapa-gallery-v2-controls.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {PLAN,MARKER,WORKFLOW,GEORGIA_GALLERY_V2_SELECTION_SHA256,V2_PARSER_SOURCE,
  checkedGeorgiaGalleryV2ReplayPlan,verifyGalleryV2ReplaySources,projectGalleryV2Replay,galleryV2ReplayMain}
  from '../scripts/catalog-next/inspect-georgia-gallery-v2-controls-replay.mjs';

const ROOT=path.resolve(new URL('..',import.meta.url).pathname),hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)),CANARY='PRIVATE_V2_REPLAY_CANARY';
const fixtures=path.join(ROOT,'tests/fixtures/catalog-next');
const video=await fs.readFile(path.join(fixtures,'autopapa-gallery-v2-video-tail.synthetic.html'),'utf8');
const singleton=await fs.readFile(path.join(fixtures,'autopapa-gallery-v2-singleton.synthetic.html'),'utf8');
const sourceUrl=id=>'https://autopapa.ge/en/usd/fixture/model/'+id;
function item(id,markup,status=200){
  const bytes=Buffer.from(markup),row={version:1,sourceOfferId:id,offerId:hash('autopapa_georgia_open:'+id).slice(0,24),sourceUrl:sourceUrl(id),
    observedAt:'2026-12-08T07:00:00.000Z',responseUrl:sourceUrl(id),httpStatus:status,contentType:'text/html',
    body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')}};
  const line=JSON.stringify(row),summary={offerId:row.offerId,sourceOfferId:id,sourceUrl:row.sourceUrl,observedAt:row.observedAt,
    httpStatus:status,body:{bytes:bytes.length,sha256:hash(bytes)},errorCode:null,transportErrorCode:null,accessChallenge:false,
    journalLineSha256:hash(line),attemptCount:1,galleryComplete:false,gallerySha256:null,imageCount:null};
  return {row,line,summary,input:{...row,bytes,expectedBytes:bytes.length,expectedSha256:hash(bytes)}};
}
function candidate(item,parsed){return {offerId:item.row.offerId,sourceOfferId:item.row.sourceOfferId,observedAt:item.row.observedAt,
  body:item.summary.body,journalLineSha256:item.summary.journalLineSha256,format:parsed.format,photoCount:parsed.photoCount,
  mediaCount:parsed.mediaCount,videoCount:parsed.videoCount,declaredMediaCount:parsed.declaredMediaCount,gallerySha256:parsed.gallerySha256};}
async function fixture({mutateVideo=value=>value,large=false,wrongLegacyHash=false,singletonControl=false}={}){
  const v=video+(large?'<!--'+CANARY.repeat(5000)+'-->':CANARY),
    extra='<button class=\"gallery__round gallery__full\" type=\"button\" aria-label=\"Fullscreen\" data-gallery-full><svg><path d=\"M0 0h1\"/></svg></button>',
    single=(singletonControl?singleton.replace('</div></body>',extra+'</div></body>'):singleton).replaceAll('900410','900411')+CANARY;
  const regular=video.replaceAll('900410','900412').replace('1 / 3','1 / 2')
    .replace(/<button type="button" data-video[^>]*>[\s\S]*?<\/button>/,'').replace(/<iframe\b[\s\S]*?<\/iframe>/,'')+CANARY;
  const empty='<html><head><link rel="canonical" href="'+sourceUrl('900413')+'"></head><body><div data-gallery><img data-gallery-main/></div>'+CANARY+'</body></html>';
  const items=[item('900410',mutateVideo(v)),item('900411',single),item('900412',regular),item('900413',empty),item('900414','',302)];
  const complete=parseAutoPapaSavedGallery(items[2].input);Object.assign(items[2].summary,{galleryComplete:true,imageCount:complete.images.length,
    gallerySha256:wrongLegacyHash?hash('wrong legacy gallery'):complete.gallerySha256});
  const plan={version:1,kind:'georgia-gallery-v2-replay-plan-v1',market:'georgia',
    replay:{legacyRows:5,legacyCompleteRows:1,legacyRejectedRows:4,candidateRows:2,untouchedUnknownRows:2},
    candidates:[candidate(items[0],parseAutoPapaSavedGalleryV2(item('900410',v).input)),candidate(items[1],parseAutoPapaSavedGalleryV2(items[1].input))]
      .sort((a,b)=>a.offerId.localeCompare(b.offerId)),
    untouchedUnknowns:[items[3],items[4]].map(({row,summary})=>({offerId:row.offerId,sourceOfferId:row.sourceOfferId,observedAt:row.observedAt,
      body:summary.body,journalLineSha256:summary.journalLineSha256,httpStatus:row.httpStatus,
      v1ParserErrorCode:row.httpStatus===302?null:'georgia_autopapa_gallery_gallery_count'})).sort((a,b)=>a.offerId.localeCompare(b.offerId))};
  const pins=structuredClone(PINS);pins.rows=items.length;
  pins.coverage={eligibleRows:5,attemptedRows:5,completeRows:1,unavailableRows:0,transportFailureRows:0,challengeRows:0,
    httpFailureRows:1,parseFailureRows:3,unattemptedRows:0,changedRows:1,retainedRows:4,images:complete.images.length,fullCensus:true,galleryCoverageComplete:false};
  const raw=Buffer.from(items.map(value=>value.line+'\n').join(''));pins.photoSource={name:'PHOTO_GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw)};
  const evidence={version:1,kind:'georgia-saved-gallery-evidence-v1',market:'georgia',generationId:pins.generationId,
    parent:{generationId:pins.parentGenerationId,manifestSha256:pins.parentManifestSha256},policy:'replace_verified_gallery_preserve_all_other_fields_v1',
    photoSource:pins.photoSource,coverage:pins.coverage,records:items.map(value=>value.summary),published:false,publicationAuthority:false};
  const e=json(evidence);pins.evidence={name:'GALLERY_ENRICHMENT.json',bytes:e.length,sha256:hash(e)};
  const manifest={kind:'georgia-local-generation-v1',generationId:pins.generationId,rows:5,sourceRows:5,sourceObservedAt:pins.sourceObservedAt,
    pricingAsOf:pins.pricingAsOf,pricingRuntimeSha:pins.pricingRuntimeSha,files:{galleryEnrichment:pins.evidence,photoGallerySource:pins.photoSource},
    galleryEnrichment:{kind:'georgia-saved-gallery-derivative-v1',evidence:pins.evidence,photoSource:pins.photoSource,coverage:pins.coverage,
      parent:evidence.parent,allNonImageFieldsPreserved:true,pricingInputsPreserved:true,sourceAndPricingDatesPreserved:true}};
  const m=json(manifest);pins.manifestSha256=hash(m);const directory=await fs.mkdtemp(path.join(os.tmpdir(),'v2-replay-fixture-')),paths={};
  for(const [name,bytes]of [['GENERATION.json',m],['GALLERY_ENRICHMENT.json',e],['PHOTO_GALLERY_SOURCE.ndjson',raw]]){
    paths[name]=path.join(directory,name);await fs.writeFile(paths[name],bytes);}
  return {items,plan,pins,paths,directory,evidence,manifest};
}
const cleanup=f=>fs.rm(f.directory,{recursive:true,force:true});

test('fixed plan binds exactly79 candidates/1027 photos and23 untouched unknowns to the actual V3 report and archive',async()=>{
  const bytes=await fs.readFile(path.join(ROOT,PLAN)),plan=JSON.parse(bytes),checked=checkedGeorgiaGalleryV2ReplayPlan(plan);
  assert.equal(hash(bytes),'b021eecb6a969d91f7183f073023b2efa28f8dd1dcf45e4e15faa1366e92108f');
  assert.equal(parserMarketStateModel('georgia').digest(plan),GEORGIA_GALLERY_V2_SELECTION_SHA256);
  assert.equal(checked.candidates.length,79);assert.equal(checked.untouchedUnknowns.length,23);
  assert.equal(checked.candidates.reduce((n,row)=>n+row.photoCount,0),1027);
  assert.equal(checked.candidates.filter(row=>row.format==='photo-video-tail-v1').length,60);
  assert.equal(checked.candidates.filter(row=>row.format==='counterless-single-photo-v1').length,19);
  assert.equal(checked.untouchedUnknowns.filter(row=>row.httpStatus===302).length,10);
  assert.equal(checked.generation.manifestSha256,PINS.manifestSha256);assert.equal(checked.generation.receiptSha256,PINS.receiptSha256);
  assert.deepEqual(checked.files,{galleryEvidence:PINS.evidence,photoSource:PINS.photoSource});
  assert.equal(checked.basis.runId,'48024856310');assert.ok(Object.isFrozen(checked.candidates[0].body));
  assert.ok(!JSON.stringify(plan).includes('https://'));
});
test('selection identity, order, body, gallery, count, original report and scope mutations reject',async()=>{
  const plan=JSON.parse(await fs.readFile(path.join(ROOT,PLAN)));
  for(const mutate of [p=>p.candidates.reverse(),p=>p.candidates[0].offerId='a'.repeat(24),p=>p.candidates[0].body.sha256='b'.repeat(64),
    p=>p.candidates[0].gallerySha256='c'.repeat(64),p=>p.candidates[0].photoCount++,p=>p.basis.reportSha256='d'.repeat(64),
    p=>p.untouchedUnknowns.pop(),p=>p.constraints.sourceRequests++,p=>p.generation.owner.runId='1',p=>p.extra='unapproved']){
    const changed=structuredClone(plan);mutate(changed);assert.throws(()=>checkedGeorgiaGalleryV2ReplayPlan(changed),/selection_plan/);}
  const reordered=Object.fromEntries(Object.entries(plan).reverse());assert.equal(checkedGeorgiaGalleryV2ReplayPlan(reordered).candidates.length,79);
});
test('V1 source bytes remain frozen and V2 source has an independently pinned identity',async()=>{
  await verifyGalleryV2ReplaySources(ROOT);assert.equal(V2_PARSER_SOURCE.sha256,'32737ce35755abe5d1292e8237879d8e77f4a610db31754737f6a1e71c23786c');
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'v2-source-pin-'));
  try{for(const [name]of Object.entries(PINS.parserSources)){await fs.mkdir(path.dirname(path.join(directory,name)),{recursive:true});
      await fs.copyFile(path.join(ROOT,name),path.join(directory,name));}
    await fs.writeFile(path.join(directory,V2_PARSER_SOURCE.name),'changed');await assert.rejects(()=>verifyGalleryV2ReplaySources(directory),/parser_source/);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});
test('full V1 replay remains exact while only selected video and singleton rows obtain separate V2 results',async()=>{
  const f=await fixture();try{const report=await projectGalleryV2Replay(f);
    assert.equal(report.passed,true);assert.deepEqual(report.legacy,{parserVersion:1,acceptedRows:1,rejectedRows:4,images:2,
      expectedAcceptedRows:1,expectedRejectedRows:4,mismatchRows:0,mismatches:[]});
    assert.deepEqual(report.candidate,{parserVersion:2,selectedRows:2,acceptedMatchingRows:2,parserRejectedRows:0,expectedMismatchRows:0,acceptedPhotoCount:3,reasonCounts:{}});
    assert.equal(report.untouchedUnknownRows,2);assert.equal(report.records.length,2);
    assert.ok(report.records.every(row=>row.parserAccepted&&row.matchesV3));
    const output=JSON.stringify(report);for(const forbidden of [CANARY,'https://','<html','sourceUrl','base64','imageUrls'])assert.ok(!output.includes(forbidden));
    assert.equal(report.limits.publicationAuthority,false);assert.equal(report.limits.currentAvailabilityProven,false);
  }finally{await cleanup(f);}
});
test('actual V2 parser rejection is a safe typed result and never converted into successful replay',async()=>{
  const f=await fixture({mutateVideo:html=>html.replace(/<iframe\b[\s\S]*?<\/iframe>/,'')});try{
    const report=await projectGalleryV2Replay(f);assert.equal(report.passed,false);assert.equal(report.candidate.parserRejectedRows,1);
    assert.equal(report.candidate.acceptedMatchingRows,1);assert.equal(report.candidate.reasonCounts.georgia_autopapa_gallery_v2_video_scope,1);
    const row=report.records.find(row=>!row.parserAccepted);assert.equal(row.actual,null);assert.equal(row.matchesV3,false);
    assert.equal(report.legacy.mismatchRows,0);assert.ok(!JSON.stringify(report).includes(CANARY));
  }finally{await cleanup(f);}
});
test('a successful new parse with a different ordered gallery hash or media count is reported as mismatch',async()=>{
  for(const field of ['gallerySha256','photoCount','mediaCount','videoCount','declaredMediaCount']){
    const f=await fixture();try{const pin=f.plan.candidates.find(row=>row.format==='photo-video-tail-v1');pin[field]=field==='gallerySha256'?hash('different order'):pin[field]+1;
      const report=await projectGalleryV2Replay(f);assert.equal(report.passed,false);assert.equal(report.candidate.parserRejectedRows,0);
      assert.equal(report.candidate.expectedMismatchRows,1);assert.equal(report.candidate.acceptedMatchingRows,1);
      assert.equal(report.candidate.reasonCounts.georgia_gallery_v2_replay_expected_mismatch,1);
    }finally{await cleanup(f);}}
});
test('full V1 replay detects an altered accepted gallery hash even when all file and manifest hashes were recomputed',async()=>{
  const f=await fixture({wrongLegacyHash:true});try{const report=await projectGalleryV2Replay(f);assert.equal(report.passed,false);
    assert.equal(report.legacy.mismatchRows,1);assert.equal(report.legacy.mismatches[0].offerId,f.items[2].row.offerId);
    assert.equal(report.legacy.mismatches[0].errorCode,'georgia_gallery_v2_replay_v1_gallery_mismatch');assert.equal(report.candidate.acceptedMatchingRows,2);
  }finally{await cleanup(f);}
});
test('replay rejects a changed candidate identity/body/line and omission or overlap of selected unknowns',async()=>{
  for(const mutate of [p=>p.candidates[0].body.bytes++,p=>p.candidates[0].journalLineSha256=hash('wrong'),p=>p.candidates[0].sourceOfferId='999999',
    p=>p.candidates[0].observedAt='2026-12-09T00:00:00.000Z',p=>{p.candidates.pop();p.replay.candidateRows--;},
    p=>p.untouchedUnknowns[0].offerId=p.candidates[0].offerId]){
    const f=await fixture();try{mutate(f.plan);await assert.rejects(()=>projectGalleryV2Replay(f),/selection/);}finally{await cleanup(f);}}
});
test('immutable evidence and complete raw file hash remain required before the replay is accepted',async()=>{
  for(const name of SELECTED_FILES){const f=await fixture();try{await fs.appendFile(f.paths[name],' ');
      await assert.rejects(()=>projectGalleryV2Replay(f));}finally{await cleanup(f);}}
});
test('large NDJSON lines preserve byte identity and deadline remains bounded across local replay',async()=>{
  const f=await fixture({large:true});try{assert.ok(Buffer.byteLength(f.items[0].line)>65536);
    const report=await projectGalleryV2Replay(f);assert.equal(report.passed,true);
    const row=report.records.find(row=>row.offerId===f.items[0].row.offerId);assert.equal(row.journalLineSha256,f.items[0].summary.journalLineSha256);
    await assert.rejects(()=>projectGalleryV2Replay({...f,clock:()=>MAX_ELAPSED_MS,started:0}),/deadline/);
  }finally{await cleanup(f);}
});
test('unapproved native invocation and dynamic selectors fail before transport and emit only a fixed safe code',async()=>{
  let requests=0;const fetcher=async()=>{requests++;throw Error(CANARY);};
  for(const argv of [['--inspect'],['--inspect','--owner',CANARY],['--verify'],['--unknown']]){
    const values=[];const status=await galleryV2ReplayMain({argv,environment:{},fetcher,output:value=>values.push(value)});
    assert.equal(status,1);assert.equal(values.length,1);assert.equal(values[0].errorCode,'georgia_gallery_v2_replay_unavailable');
    assert.equal(values[0].passed,false);assert.ok(!JSON.stringify(values).includes(CANARY));}
  assert.equal(requests,0);
});
test('new workflow uses its own marker and artifact, read-only permissions and unchanged bounded reader',async()=>{
  const workflow=await fs.readFile(path.join(ROOT,'.github/workflows/inspect-georgia-gallery-v2-controls-replay.yml'),'utf8');
  assert.ok(workflow.includes(MARKER));assert.ok(WORKFLOW.includes('inspect-georgia-gallery-v2-controls-replay.yml@refs/heads/main'));
  for(const text of ['contents: read','timeout-minutes: 30','fetch-depth: 2','persist-credentials: false','georgia-gallery-v2-controls-replay-readonly-v6.json',
    'tests/catalog-next-inspect-georgia-gallery-v2-controls-replay.test.mjs','tests/catalog-next-inspect-georgia-gallery-unknown.test.mjs'])assert.ok(workflow.includes(text));
  for(const forbidden of ['workflow_dispatch','npm ','curl ','ssh ','contents: write','--owner','--generation'])assert.ok(!workflow.includes(forbidden));
  assert.ok(workflow.indexOf('--verify')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID'));
});


test('the observed fullscreen profile participates in exact whole-archive replay without changing V1 acceptance',async()=>{
  const f=await fixture({singletonControl:true});try{
    const report=await projectGalleryV2Replay(f);assert.equal(report.passed,true);assert.equal(report.legacy.acceptedRows,1);
    assert.equal(report.legacy.rejectedRows,4);assert.equal(report.legacy.mismatchRows,0);
    assert.equal(report.candidate.acceptedMatchingRows,2);assert.equal(report.candidate.acceptedPhotoCount,3);
    assert.equal(report.untouchedUnknownRows,2);
  }finally{await cleanup(f);}
});
