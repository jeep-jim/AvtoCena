import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {galleryRepairFixture,archiveRepairFixture,hash,digest,selectionDigest} from './helpers/georgia-gallery-repair-fixture.mjs';
import {buildGeorgiaGalleryRepairGeneration,georgiaGalleryRepairGenerationProof,verifyGeorgiaGalleryRepairInheritance,
  assertGeorgiaGalleryRepairCandidate,checkedGeorgiaGalleryRepairSelection} from '../scripts/catalog-next/georgia-gallery-repair.mjs';
import {isVerifiedAutoPapaGallery} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {isVerifiedAutoPapaGalleryV2} from '../scripts/catalog-next/georgia-autopapa-gallery-v2-controls.mjs';
import {isVerifiedAutoPapaGalleryV2 as isVerifiedFrozenV2} from '../scripts/catalog-next/georgia-autopapa-gallery-v2.mjs';

function rows(filename){const db=new DatabaseSync(filename,{readOnly:true});try{return db.prepare('SELECT * FROM offers ORDER BY id').all();}finally{db.close();}}
const strip=value=>{const row=structuredClone(value);delete row.images;delete row.cardImageUrl;return row;};
const verifyArgs=(f,result)=>({manifest:result.manifest,reference:{...f.parent.reference,generationId:result.manifest.generationId,
  owner:{...f.parent.reference.owner,runId:'77'},manifestSha256:result.manifestSha256},paths:result.paths,
  expectedParentReference:f.parent.reference,selectionPlan:f.selectionPlan,selectionPlanSha256:f.args.selectionPlanSha256});

test('typed repair preserves V1 galleries, unknown rows, all nonimage fields and the original 16-file graph',async t=>{
  const f=await galleryRepairFixture(t),result=await buildGeorgiaGalleryRepairGeneration(f.args),proof=georgiaGalleryRepairGenerationProof(result);
  assert.equal(proof.kind,'georgia-gallery-repair-generation-proof-v2');assert.equal(proof.selectionPlanSha256,f.args.selectionPlanSha256);
  assert.throws(()=>georgiaGalleryRepairGenerationProof(structuredClone(result)),/result_authority/);
  assert.equal(result.manifest.galleryEnrichment.version,2);assert.deepEqual(result.manifest.galleryEnrichment.parent,f.parent.reference);
  assert.deepEqual(result.manifest.galleryEnrichment.fieldParent,f.fieldParent.reference);
  assert.equal(Object.keys(result.paths).length,16);
  assert.deepEqual(result.galleryEvidence.repairCoverage,{selectedRows:2,changedRows:2,verifiedV1Rows:4,verifiedV2Rows:2,untouchedUnknownRows:1,verifiedV2Images:4});
  assert.equal(result.galleryEvidence.coverage.completeRows,6);assert.equal(result.galleryEvidence.coverage.retainedRows,1);
  assert.equal(result.galleryEvidence.coverage.fullCensus,true);assert.equal(result.galleryEvidence.coverage.galleryCoverageComplete,false);
  assert.equal(result.galleryEvidence.invariants.changedRowsScope,'immediate_photo_parent');
  assert.deepEqual(result.galleryEvidence.parentGalleryEvidence,f.parentGeneration.galleryEvidence);assert.deepEqual(result.galleryEvidence.parentReceipt,f.parent.receipt);
  const before=new Map(rows(f.parent.paths['details.sqlite']).map(row=>[row.id,row])),selected=new Set(f.selectionPlan.candidates.map(row=>row.offerId));
  for(const row of rows(result.paths['details.sqlite'])){
    const old=before.get(row.id);
    for(const key of ['full_json','projection_json'])assert.deepEqual(strip(JSON.parse(row[key])),strip(JSON.parse(old[key])));
    for(const key of Object.keys(row).filter(key=>!['full_json','full_sha256','projection_json','projection_sha256'].includes(key)))assert.deepEqual(row[key],old[key]);
    if(!selected.has(row.id))assert.deepEqual(row,old);
  }
  const replaced=new Set(['GENERATION.json','GALLERY_ENRICHMENT.json','details.sqlite','query.sqlite','DISPOSITIONS.ndjson','RECONCILIATION.json']);
  for(const name of Object.keys(result.paths))if(!replaced.has(name))assert.deepEqual(await fs.readFile(result.paths[name]),await fs.readFile(f.parent.paths[name]),name);
  const verified=await verifyGeorgiaGalleryRepairInheritance(verifyArgs(f,result));
  assert.deepEqual(verified.parentReference,f.fieldParent.reference);assert.deepEqual(verified.immediateParentReference,f.parent.reference);
  assert.equal([...verified.observations.values()].filter(row=>isVerifiedAutoPapaGallery(row.gallery)).length,4);
  assert.equal([...verified.observations.values()].filter(row=>isVerifiedAutoPapaGalleryV2(row.gallery)).length,2);
  assert.equal([...verified.observations.values()].filter(row=>isVerifiedFrozenV2(row.gallery)).length,0);
  const original=new Map(rows(f.fieldParent.paths['details.sqlite']).map(row=>[row.id,row]));
  for(const row of rows(result.paths['details.sqlite'])){
    const reconstructed=verified.parentOffer(row);assert.equal(digest(reconstructed.full),original.get(row.id).full_sha256);
    assert.equal(digest(reconstructed.projection),original.get(row.id).projection_sha256);
  }
});

test('a selected complete V2 gallery can preserve identical accepted images without an empty change bridge',async t=>{
  const f=await galleryRepairFixture(t,{videoPhotos:2}),result=await buildGeorgiaGalleryRepairGeneration(f.args);
  assert.equal(result.galleryEvidence.repairCoverage.selectedRows,2);assert.equal(result.galleryEvidence.repairCoverage.changedRows,1);
  assert.equal(result.galleryEvidence.bridges.length,1);assert.equal(result.galleryEvidence.records.length,2);
  await verifyGeorgiaGalleryRepairInheritance(verifyArgs(f,result));
});

test('self-contained repair verifies and admits a saved candidate after both predecessor storage owners disappear',async t=>{
  const f=await galleryRepairFixture(t),result=await buildGeorgiaGalleryRepairGeneration(f.args),saved=await archiveRepairFixture(result,f.store,77);
  await fs.rm(f.parent.directory,{recursive:true,force:true});await fs.rm(f.fieldParent.directory,{recursive:true,force:true});f.store.objects.clear();
  const replacement={version:2,kind:'georgia-saved-gallery-repair-install-v2',market:'georgia',previous:f.parent.reference,candidate:saved.reference};
  assert.equal(await assertGeorgiaGalleryRepairCandidate(saved,replacement,{selectionPlan:f.selectionPlan,selectionPlanSha256:f.args.selectionPlanSha256}),saved);
  const proof=await verifyGeorgiaGalleryRepairInheritance({...verifyArgs(f,result),reference:saved.reference});
  assert.equal(proof.coverage.completeRows,6);assert.equal(proof.observations.size,7);
});

test('selected claims are checked against fresh branded raw parsing before any output directory exists',async t=>{
  const f=await galleryRepairFixture(t);
  const cases=[
    ['wrong ordered images',plan=>{plan.candidates[0].gallerySha256='f'.repeat(64);},/selected_authority/],
    ['wrong media count',plan=>{const row=plan.candidates.find(value=>value.videoCount===1);row.photoCount++;row.mediaCount++;row.declaredMediaCount++;},/selected_authority/],
    ['wrong raw line',plan=>{plan.candidates[0].journalLineSha256='f'.repeat(64);},/selection_observation/],
    ['wrong body',plan=>{plan.candidates[0].body.sha256='f'.repeat(64);},/selection_observation/],
    ['borrowed offer identity',plan=>{plan.candidates[0].sourceOfferId='999999';},/selection_record/],
    ['V1 layout tag cannot create V2 authority',plan=>{plan.candidates[0].format='ordinary-v1';},/selection_format/],
    ['duplicate selection',plan=>{plan.candidates[1]=structuredClone(plan.candidates[0]);},/selection_record/],
  ];
  for(const [index,[name,change,pattern]]of cases.entries())await t.test(name,async()=>{
    const plan=structuredClone(f.selectionPlan);change(plan);const outputDirectory=path.join(f.f.root,'rejected-selection-'+index);
    await assert.rejects(buildGeorgiaGalleryRepairGeneration({...f.args,selectionPlan:plan,selectionPlanSha256:selectionDigest(plan),outputDirectory}),pattern);
    await assert.rejects(fs.access(outputDirectory),{code:'ENOENT'});
  });
});

test('revoked authority, wrong fixed parent and changed selection hash cannot create an output',async t=>{
  const f=await galleryRepairFixture(t);
  for(const [index,options,pattern]of [
    [0,{assertAuthority:async()=>false},/authority/],
    [1,{expectedParentReference:{...f.parent.reference,manifestSha256:'f'.repeat(64)}},/selection_pin/],
    [2,{selectionPlanSha256:'f'.repeat(64)},/selection_pin/],
  ]){
    const outputDirectory=path.join(f.f.root,'rejected-authority-'+index);
    await assert.rejects(buildGeorgiaGalleryRepairGeneration({...f.args,...options,outputDirectory}),pattern);
    await assert.rejects(fs.access(outputDirectory),{code:'ENOENT'});
  }
});

test('one unsupported selected saved format blocks the entire repair before output creation',async t=>{
  const f=await galleryRepairFixture(t,{invalidSingleton:true});
  await assert.rejects(buildGeorgiaGalleryRepairGeneration(f.args),/georgia_autopapa_gallery_v2_singleton_media/);
  await assert.rejects(fs.access(f.args.outputDirectory),{code:'ENOENT'});
});

test('parent modification after selected parsing is caught before output creation',async t=>{
  const f=await galleryRepairFixture(t);
  await assert.rejects(buildGeorgiaGalleryRepairGeneration({...f.args,onProgress:async value=>{
    assert.equal(value.phase,'georgia_gallery_repair_selected_verified');
    const filename=f.parent.paths['PHOTO_GALLERY_SOURCE.ndjson'];await fs.chmod(filename,0o600);await fs.appendFile(filename,'\n');
  }}),/parent_changed/);
  await assert.rejects(fs.access(f.args.outputDirectory),{code:'ENOENT'});
});

test('pre-existing output retains its manifest after an EEXIST refusal',async t=>{
  const f=await galleryRepairFixture(t);await fs.mkdir(f.args.outputDirectory);
  const filename=path.join(f.args.outputDirectory,'GENERATION.json'),bytes=Buffer.from('{"unrelatedExistingOutput":true}');await fs.writeFile(filename,bytes);
  await assert.rejects(buildGeorgiaGalleryRepairGeneration(f.args),{code:'EEXIST'});
  assert.deepEqual(await fs.readFile(filename),bytes);
});

test('receipt hash and exact safe file set are checked before any parent filesystem read',async t=>{
  const f=await galleryRepairFixture(t),receipt=structuredClone(f.parent.receipt),outside=path.join(f.f.root,'outside-sentinel');
  await fs.writeFile(outside,'not an allowed parent file');receipt.files[0].name='../outside-sentinel';
  const originalLstat=fs.lstat,originalReadFile=fs.readFile,reads=[];
  fs.lstat=async(...args)=>{reads.push(String(args[0]));return originalLstat(...args);};
  fs.readFile=async(...args)=>{reads.push(String(args[0]));return originalReadFile(...args);};
  try{
    await assert.rejects(buildGeorgiaGalleryRepairGeneration({...f.args,parentReceipt:receipt}),/receipt/);
    assert.deepEqual(reads,[]);
    // Even an independently supplied matching receipt digest cannot admit a
    // traversal name: the finite file set is checked before path resolution.
    const reference={...f.parent.reference,receiptSha256:digest(receipt)},plan=structuredClone(f.selectionPlan);plan.generation=reference;
    await assert.rejects(buildGeorgiaGalleryRepairGeneration({...f.args,parentReceipt:receipt,expectedParentReference:reference,
      selectionPlan:plan,selectionPlanSha256:selectionDigest(plan)}),/receipt_files/);
    assert.deepEqual(reads,[]);
  }finally{fs.lstat=originalLstat;fs.readFile=originalReadFile;}
  await assert.rejects(fs.access(f.args.outputDirectory),{code:'ENOENT'});
});

async function cloneOutput(result,directory){
  await fs.cp(path.dirname(result.manifestPath),directory,{recursive:true,errorOnExist:true});
  const clone=structuredClone(result);clone.paths=Object.fromEntries(Object.keys(result.paths).map(name=>[name,path.join(directory,name)]));
  clone.files=clone.paths;clone.manifestPath=clone.paths['GENERATION.json'];return clone;
}
async function writeMutable(filename,bytes){await fs.chmod(filename,0o600);await fs.writeFile(filename,bytes);}
async function reseal(result,{evidence,changedFiles=[]}={}){
  if(evidence){await writeMutable(result.paths['GALLERY_ENRICHMENT.json'],JSON.stringify(evidence));changedFiles.push('GALLERY_ENRICHMENT.json');}
  for(const name of new Set(changedFiles)){
    const raw=await fs.readFile(result.paths[name]),key=Object.keys(result.manifest.files).find(key=>result.manifest.files[key].name===name);
    if(key)result.manifest.files[key]={name,bytes:raw.length,sha256:hash(raw)};
  }
  result.manifest.galleryEnrichment.evidence=result.manifest.files.galleryEnrichment;result.manifest.queryIndex.file=result.manifest.files.query;
  await writeMutable(result.manifestPath,JSON.stringify(result.manifest));result.manifestSha256=digest(result.manifest);
}

test('independent verifier rejects resealed evidence forgeries after ancestors are unavailable',async t=>{
  const f=await galleryRepairFixture(t),result=await buildGeorgiaGalleryRepairGeneration(f.args);
  await fs.rm(f.parent.directory,{recursive:true,force:true});await fs.rm(f.fieldParent.directory,{recursive:true,force:true});f.store.objects.clear();
  const cases=[
    ['old V1 evidence cannot be reinterpreted',value=>{value.parentGalleryEvidence.records[0].imageCount=999;},/evidence_binding/],
    ['old receipt including pricing archive cannot be substituted',value=>{value.parentReceipt.files.find(row=>row.name==='PRICING_CONTEXT.tar.gz').sha256='f'.repeat(64);},/receipt/],
    ['serialized parser flags cannot replace genuine replay',value=>{value.records[0].gallerySha256='f'.repeat(64);},/repair_coverage/],
    ['unresolved row cannot acquire a change bridge',value=>{value.bridges[0].id=f.selectionPlan.untouchedUnknowns[0].offerId;value.bridges.sort((a,b)=>a.id.localeCompare(b.id));},/unselected_photo_change/],
    ['verified image positions are not net new image counts',value=>{value.repairCoverage.verifiedV2Images++;},/repair_coverage/],
    ['changed rows remain bound to the immediate photo parent',value=>{value.invariants.changedRowsScope='field_ancestor';},/protected_table_hash/],
  ];
  for(const [index,[name,change,pattern]]of cases.entries())await t.test(name,async()=>{
    const next=await cloneOutput(result,path.join(f.f.root,'forged-proof-'+index)),evidence=structuredClone(result.galleryEvidence);change(evidence);
    await reseal(next,{evidence});await assert.rejects(verifyGeorgiaGalleryRepairInheritance(verifyArgs(f,next)),pattern);
  });
});

test('independent verifier rejects resealed nonimage, SQL price, nonselected photo and pricing-context mutations',async t=>{
  const f=await galleryRepairFixture(t),result=await buildGeorgiaGalleryRepairGeneration(f.args);
  const cases=[
    ['nonimage offer field',async next=>{
      const file=next.paths['details.sqlite'];await fs.chmod(file,0o600);const db=new DatabaseSync(file);
      try{const row=db.prepare('SELECT * FROM offers WHERE id=?').get(f.selectionPlan.candidates[0].offerId),full=JSON.parse(row.full_json);full.mileageKm=(full.mileageKm??0)+1;
        const raw=JSON.stringify(full);db.prepare('UPDATE offers SET full_json=?,full_sha256=? WHERE id=?').run(raw,hash(raw),row.id);}finally{db.close();}
      await reseal(next,{changedFiles:['details.sqlite']});
    },/bridge_current|bridge_parent|field_hash_bridge/],
    ['city price row',async next=>{
      const file=next.paths['query.sqlite'];await fs.chmod(file,0o600);const db=new DatabaseSync(file);
      try{db.exec('UPDATE city_prices SET filter_rub=filter_rub+1');}finally{db.close();}
      await reseal(next,{changedFiles:['query.sqlite']});
    },/query_hash_bridge|protected_table_hash/],
    ['already verified V1 gallery',async next=>{
      const file=next.paths['details.sqlite'];await fs.chmod(file,0o600);const db=new DatabaseSync(file);
      try{const id=f.parentGeneration.galleryEvidence.records.find(row=>row.galleryComplete).offerId,
        row=db.prepare('SELECT * FROM offers WHERE id=?').get(id),full=JSON.parse(row.full_json);full.images=full.images.slice(0,1);
        const raw=JSON.stringify(full);db.prepare('UPDATE offers SET full_json=?,full_sha256=? WHERE id=?').run(raw,hash(raw),id);}finally{db.close();}
      await reseal(next,{changedFiles:['details.sqlite']});
    },/bridge_current|field_hash_bridge/],
    ['pricing context archive',async next=>{
      await fs.chmod(next.paths['PRICING_CONTEXT.tar.gz'],0o600);await fs.appendFile(next.paths['PRICING_CONTEXT.tar.gz'],'tamper');
    },/file_checksum/],
  ];
  for(const [index,[name,change,pattern]]of cases.entries())await t.test(name,async()=>{
    const next=await cloneOutput(result,path.join(f.f.root,'forged-data-'+index));await change(next);
    await assert.rejects(verifyGeorgiaGalleryRepairInheritance(verifyArgs(f,next)),pattern);
  });
});

test('candidate admission binds the exact previous reference and complete private receipt',async t=>{
  const f=await galleryRepairFixture(t),result=await buildGeorgiaGalleryRepairGeneration(f.args),saved=await archiveRepairFixture(result,f.store,77),
    replacement={version:2,kind:'georgia-saved-gallery-repair-install-v2',market:'georgia',previous:f.parent.reference,candidate:saved.reference},
    options={selectionPlan:f.selectionPlan,selectionPlanSha256:f.args.selectionPlanSha256};
  await assert.rejects(assertGeorgiaGalleryRepairCandidate(saved,{...replacement,previous:f.fieldParent.reference},options),/replacement_reference/);
  const receipt=structuredClone(saved.receipt);receipt.files=receipt.files.filter(row=>row.name!=='PRICING_CONTEXT.tar.gz');
  const reference={...saved.reference,receiptSha256:digest(receipt)};
  await assert.rejects(assertGeorgiaGalleryRepairCandidate({...saved,receipt,reference},{...replacement,candidate:reference},options),/receipt_files/);
  await assert.rejects(assertGeorgiaGalleryRepairCandidate(saved,{...replacement,version:1,kind:'georgia-saved-gallery-install-v1'},options),/replacement/);
});

test('selection validation rejects request authority and preserves the reviewed semantic digest',async t=>{
  const f=await galleryRepairFixture(t),checked=checkedGeorgiaGalleryRepairSelection(f.selectionPlan,{expectedParentReference:f.parent.reference,selectionPlanSha256:f.args.selectionPlanSha256});
  assert.ok(Object.isFrozen(checked)&&Object.isFrozen(checked.candidates[0]));assert.equal(selectionDigest(checked),f.args.selectionPlanSha256);
  const plan=structuredClone(f.selectionPlan);plan.constraints.sourceRequests=1;
  assert.throws(()=>checkedGeorgiaGalleryRepairSelection(plan,{expectedParentReference:f.parent.reference,selectionPlanSha256:selectionDigest(plan)}),/selection_constraints/);
});
