import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setup,id,runtimeSha} from './helpers/georgia-field-runtime-fixture.mjs';
import {buildGeorgiaFieldGeneration} from '../scripts/catalog-next/georgia-field-generation.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_NATIONAL_RUNTIME as CATALOG_RECOVERY_RUNTIME,
  japanNationalReleaseBindingReady as catalogRecoveryReleaseBindingReady} from '../scripts/catalog-next/catalog-recovery-scope.mjs';
import {GEORGIA_FIELD_CONTEXT_SHA256,GEORGIA_BODY_CONTEXT_SHA256} from '../scripts/catalog-next/georgia-saved-field-values.mjs';
import {GEORGIA_FIELD_INSTALL_OPERATION,GEORGIA_FIELD_INSTALL_PLAN,GEORGIA_FIELD_INSTALL_PREVIOUS,
  validateGeorgiaFieldInstallPlan,readGeorgiaFieldInstallPlan,assertGeorgiaFieldCandidate} from '../scripts/catalog-next/georgia-field-install.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const clone=structuredClone,servingRuntimeSha=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha;
const plan={market:'georgia',runtimeSha:'21abbc5081cfda6175d237fd3a3b11c0d6b7194b'},preparationPlan={runtimeSha};
function reviewedPlan(serving=servingRuntimeSha){
  const previous=clone(GEORGIA_FIELD_INSTALL_PREVIOUS),candidate={...clone(previous),generationId:'gen_georgia_987654321_1',
    owner:{runId:'987654321',attempt:'1',revision:'a'.repeat(40)},manifestSha256:'b'.repeat(64),receiptSha256:'c'.repeat(64)};
  return {version:1,kind:'georgia-saved-field-install-v1',market:'georgia',servingRuntimeSha:serving,previous,candidate};
}
async function writeFile(filename,bytes){await fs.chmod(filename,0o600);await fs.writeFile(filename,bytes);}
async function repin(generation,key){
  const filename=generation.paths[key],bytes=await fs.readFile(filename),pin={name:path.basename(filename),bytes:bytes.length,sha256:hash(bytes)};
  generation.manifest.files[key]=pin;
  if(key==='fieldEnrichment')generation.manifest.fieldEnrichment.evidence=pin;
  if(key==='query')generation.manifest.queryIndex.file=pin;
}
async function mutateEvidence(generation,mutate){
  const evidence=JSON.parse(await fs.readFile(generation.paths.fieldEnrichment,'utf8'));mutate(evidence);
  await writeFile(generation.paths.fieldEnrichment,JSON.stringify(evidence)+'\n');await repin(generation,'fieldEnrichment');
}
async function fixture(t,mutate,{dom=false,isolateConflicts=false,serving=servingRuntimeSha}={}){
  const f=await setup(t,{presentation:true,dom}),generation=await buildGeorgiaFieldGeneration({...f.args,isolateConflicts});
  // Positive cases use only the actual producer. Negative cases deliberately
  // corrupt that output before the real private saver seals it, so rejection
  // must come from the content proof rather than a stale transport checksum.
  if(mutate){await mutate(generation,f);await writeFile(generation.paths.manifest,JSON.stringify(generation.manifest)+'\n');}
  const manifestSha256=hash(await fs.readFile(generation.paths.manifest)),owner={runId:'73',attempt:'1',revision:'f'.repeat(40)},
    scope=parserMarketScope('georgia'),objects=new Map(),writes=[];
  const rawStorage={market:'georgia',assertPrivateBucket:async()=>({verified:true}),
    async read(key){scope.key(key);return objects.has(key)?{found:true,etag:'"saved"',data:Buffer.from(objects.get(key))}:{found:false,etag:null,data:null};},
    async write(key,bytes,condition){scope.key(key);assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
      writes.push(key);objects.set(key,Buffer.from(bytes));}};
  const storage=createPrivateParserGenerationStorage({market:'georgia',owner,storage:rawStorage}),
    binding={market:'georgia',generationId:f.args.generationId,runtimeSha,
      sourceDescriptorSha256:generation.manifest.files.source.sha256,generationManifestSha256:manifestSha256};
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage,files:generation.files,binding}),
    restored=await restorePrivateParserGeneration({market:'georgia',owner,storage,expectedReceiptSha256:saved.receiptSha256,
      outputDirectory:path.join(f.root,'restored'),names:Object.keys(generation.files)});
  const previous=f.args.expectedParentReference,candidate={...clone(previous),owner,generationId:f.args.generationId,
    manifestSha256,receiptSha256:saved.receiptSha256};
  const replacement={version:1,kind:'georgia-saved-field-install-v1',market:'georgia',servingRuntimeSha:serving,previous,candidate};
  return {...f,generation,writes,replacement,saved:{...restored,reference:candidate,
    manifest:JSON.parse(await fs.readFile(restored.paths['GENERATION.json'],'utf8')),
    fieldEvidence:JSON.parse(await fs.readFile(restored.paths['FIELD_ENRICHMENT.json'],'utf8'))}};
}

test('the exact accepted predecessor and bound C7 runtime retain strict field-install plan validation',()=>{
  assert.equal(GEORGIA_FIELD_INSTALL_OPERATION,'install-georgia-saved-fields-v1');
  const input=reviewedPlan(),value=validateGeorgiaFieldInstallPlan(input,{plan,preparationPlan});
  assert.deepEqual(value,input);assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.candidate.owner));
  input.candidate.owner.revision='d'.repeat(40);assert.notEqual(value.candidate.owner.revision,input.candidate.owner.revision);
  const invalid=[
    value=>{value.candidate=null;},value=>{value.previous=null;},value=>{value.kind='georgia-saved-fields-install-v1';},
    value=>{value.market='green';},value=>{value.extra=true;},value=>{value.servingRuntimeSha='6e493dd3c8ddf86dc44904391ca69cd9454d39c5';},
    value=>{value.previous.manifestSha256='d'.repeat(64);},value=>{value.candidate.manifestSha256=value.previous.manifestSha256;},
    value=>{value.candidate.receiptSha256=value.previous.receiptSha256;},value=>{value.candidate.owner=clone(value.previous.owner);},
    ...['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'].map(key=>value=>{
      value.candidate[key]=key.endsWith('At')||key==='pricingAsOf'?'2026-01-01T00:00:00.000Z':key==='runtimeSha'?'d'.repeat(40):
        key==='sourceRoot'?'catalog/market-rebuild/v1/georgia/runs/999/1/source/':'d'.repeat(64);
    }),
  ];
  for(const change of invalid){const value=reviewedPlan();change(value);assert.throws(()=>validateGeorgiaFieldInstallPlan(value,{plan,preparationPlan}));}
  for(const arguments_ of [{plan:{...plan,market:'green'},preparationPlan},{plan:{...plan,runtimeSha:servingRuntimeSha},preparationPlan},
    {plan,preparationPlan:{runtimeSha:servingRuntimeSha}}])assert.throws(()=>validateGeorgiaFieldInstallPlan(reviewedPlan(),arguments_),/field_install_plan/);
});

test('the reviewed J1 successor arms the same strict field plan without broadening its data or runtime identities',()=>{
  const input=reviewedPlan(JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha),
    value=validateGeorgiaFieldInstallPlan(input,{plan,preparationPlan});
  assert.deepEqual(value,input);assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.candidate.owner));
  assert.equal(JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.retainedRuntime,servingRuntimeSha);
  assert.equal(value.candidate.runtimeSha,GEORGIA_FIELD_INSTALL_PREVIOUS.runtimeSha);
  assert.deepEqual(value.previous,GEORGIA_FIELD_INSTALL_PREVIOUS);
  for(const serving of ['a'.repeat(40),plan.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.retainedRuntime,
    JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeTree])
    assert.throws(()=>validateGeorgiaFieldInstallPlan({...input,servingRuntimeSha:serving},{plan,preparationPlan}),/field_install_plan/);
  for(const change of [v=>{v.previous.manifestSha256='d'.repeat(64);},v=>{v.candidate.sourceObservedAt='2026-01-01T00:00:00.000Z';},
    v=>{v.candidate.runtimeSha=JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha;}]){
    const invalid=structuredClone(input);change(invalid);
    assert.throws(()=>validateGeorgiaFieldInstallPlan(invalid,{plan,preparationPlan}),/field_install_(previous_reference|reference)/);
  }
});

test('the exact current catalog recovery runtime can serve the derivative without changing its data producer',()=>{
  assert.equal(catalogRecoveryReleaseBindingReady(),true);
  assert.equal(CATALOG_RECOVERY_RUNTIME,'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296');
  const input=reviewedPlan(CATALOG_RECOVERY_RUNTIME),value=validateGeorgiaFieldInstallPlan(input,{plan,preparationPlan});
  assert.deepEqual(value,input);assert.equal(value.previous.runtimeSha,GEORGIA_FIELD_INSTALL_PREVIOUS.runtimeSha);
  assert.equal(value.candidate.runtimeSha,GEORGIA_FIELD_INSTALL_PREVIOUS.runtimeSha);
});

test('the on-disk plan reader refuses an unarmed plan, links and non-regular files',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-install-plan-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const filename=path.join(root,GEORGIA_FIELD_INSTALL_PLAN);await fs.mkdir(path.dirname(filename),{recursive:true});
  await fs.writeFile(filename,JSON.stringify(reviewedPlan()));
  assert.deepEqual(await readGeorgiaFieldInstallPlan({root,plan,preparationPlan}),reviewedPlan());
  await fs.writeFile(filename,JSON.stringify({...reviewedPlan(),candidate:null}));
  await assert.rejects(readGeorgiaFieldInstallPlan({root,plan,preparationPlan}),/unarmed/);
  const target=path.join(root,'target.json');await fs.rename(filename,target);await fs.symlink(target,filename);
  await assert.rejects(readGeorgiaFieldInstallPlan({root,plan,preparationPlan}),/plan_file/);
  await fs.unlink(filename);await fs.link(target,filename);
  await assert.rejects(readGeorgiaFieldInstallPlan({root,plan,preparationPlan}),/plan_file/);
  await fs.unlink(filename);await fs.mkdir(filename);
  await assert.rejects(readGeorgiaFieldInstallPlan({root,plan,preparationPlan}),/plan_file/);
});

test('real producer → private save → exact restore verifies all canonical records without mutation or per-record authority reads',async t=>{
  const f=await fixture(t),before=new Map();for(const [name,file] of Object.entries(f.saved.paths))before.set(name,hash(await fs.readFile(file)));
  let guards=0;assert.equal(await assertGeorgiaFieldCandidate(f.saved,f.replacement,{assertAuthority:async()=>{guards++;return true;}}),f.saved);
  assert.equal(guards,2);assert.equal(f.saved.fieldEvidence.coverage.verifiedRows,7);
  assert.equal(f.saved.fieldEvidence.records.length,7);assert.equal(f.saved.manifest.sourceRows,8);assert.equal(f.saved.manifest.rows,7);
  assert.equal(f.saved.receipt.files.length,14);assert.ok(f.writes.every(key=>key.startsWith(parserMarketScope('georgia').generationRoot(f.replacement.candidate.owner)+'/')));
  assert.equal(f.writes.some(key=>key.includes('/state/')),false);
  const zero=f.saved.fieldEvidence.records.find(row=>row.record.id===id('970001'));
  assert.equal(zero.record.fields.mileageKm.value,0);assert.equal(zero.decisions.mileageKm.outcome,'filled');
  const duplicate=f.saved.fieldEvidence.records.find(row=>row.record.id===id('970002'));
  assert.equal(duplicate.record.fields.mileageKm.value,32000);assert.equal(duplicate.record.provenance.sourcePageNumber,2);
  assert.equal(duplicate.record.fields.drive.status,'missing');assert.equal(duplicate.detailDrive.value,'awd');
  assert.equal(duplicate.decisions.drive.outcome,'already_equal');
  assert.equal(f.saved.fieldEvidence.records.find(row=>row.record.id===id('970005')).decisions.bodyType.outcome,'retained_index_conflict');
  assert.equal(f.saved.fieldEvidence.records.find(row=>row.record.id===id('970007')).decisions.mileageKm.outcome,'retained_preview_conflict');
  for(const [name,file] of Object.entries(f.saved.paths))assert.equal(hash(await fs.readFile(file)),before.get(name));
});

test('real captured current DOM primary-km, separate-body-badge and transmission witnesses survive the full private install proof',async t=>{
  const f=await fixture(t,undefined,{dom:true});
  assert.equal(await assertGeorgiaFieldCandidate(f.saved,f.replacement),f.saved);
  const records=f.saved.fieldEvidence.records,zero=records.find(row=>row.record.id===id('970001')),
    winner=records.find(row=>row.record.id===id('970002'));
  for(const summary of [zero,winner]){
    const fields=summary.record.fields;
    assert.equal(fields.mileageKm.witness.kind,'autopapa_saved_card_primary_km_v1');
    assert.equal(fields.mileageKm.witness.layoutEvidenceSha256,GEORGIA_FIELD_CONTEXT_SHA256);
    assert.equal(fields.mileageKm.witness.conversion,null);assert.equal(fields.mileageKm.witness.secondary.role,'source_display_only');
    assert.equal(fields.bodyType.witness.kind,'autopapa_saved_card_body_badge_v1');
    assert.equal(fields.bodyType.witness.layoutEvidenceSha256,GEORGIA_BODY_CONTEXT_SHA256);
    assert.equal(fields.bodyType.witness.separateFromCanonicalTitleLink,true);
    assert.equal(fields.transmission.witness.kind,'autopapa_saved_card_transmission_v1');
    assert.equal(fields.transmission.witness.layoutEvidenceSha256,GEORGIA_FIELD_CONTEXT_SHA256);
    assert.equal(fields.transmission.value,'automatic');assert.equal(fields.drive.status,'missing');
    for(const field of ['mileageKm','bodyType','transmission'])assert.equal(summary.decisions[field].outcome,'filled');
  }
  assert.equal(zero.record.fields.mileageKm.value,0);assert.equal(zero.record.fields.bodyType.value,'sedan');
  assert.equal(winner.record.fields.mileageKm.value,32000);assert.equal(winner.record.fields.mileageKm.witness.primary.numberToken,'32 000');
  assert.equal(winner.record.fields.bodyType.value,'hatchback');assert.equal(winner.record.provenance.sourcePageNumber,2);
  assert.equal(f.saved.fieldEvidence.coverage.verifiedRows,7);assert.equal(f.saved.receipt.files.length,14);
});

test('J1 serving runtime verifies the real captured and privately restored field derivative with unchanged pricing',async t=>{
  const f=await fixture(t,undefined,{dom:true,serving:JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha}),
    before=new Map(await Promise.all(Object.entries(f.saved.paths).map(async([name,file])=>[name,hash(await fs.readFile(file))])));
  let guards=0;
  assert.equal(await assertGeorgiaFieldCandidate(f.saved,f.replacement,{assertAuthority:async()=>{guards++;return true;}}),f.saved);
  assert.equal(guards,2);assert.equal(f.saved.receipt.files.length,14);
  assert.equal(f.saved.fieldEvidence.coverage.verifiedRows,7);
  assert.equal(f.saved.manifest.pricingRuntimeSha,runtimeSha);assert.equal(f.replacement.candidate.runtimeSha,runtimeSha);
  assert.equal(f.saved.fieldEvidence.records.find(row=>row.record.id===id('970001')).record.fields.mileageKm.value,0);
  assert.equal(f.saved.fieldEvidence.records.find(row=>row.record.id===id('970002')).record.fields.bodyType.value,'hatchback');
  for(const serving of ['a'.repeat(40),GEORGIA_FILTER_EXACT_SOURCE_PROOF.retainedRuntime,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeTree])
    await assert.rejects(assertGeorgiaFieldCandidate(f.saved,{...f.replacement,servingRuntimeSha:serving}),/field_install_replacement/);
  for(const [name,file]of Object.entries(f.saved.paths))assert.equal(hash(await fs.readFile(file)),before.get(name));
});

test('sealed receipt, restored object and actual file mismatches are rejected before a candidate can be used',async t=>{
  for(const [name,mutate,pattern] of [
    ['reference',async f=>{f.saved.reference={...f.saved.reference,manifestSha256:'a'.repeat(64)};},/saved_reference/],
    ['receipt',async f=>{f.saved.receipt.published=true;},/saved_receipt/],
    ['manifest object',async f=>{f.saved.manifest.rows--;},/saved_object_changed/],
    ['evidence object',async f=>{f.saved.fieldEvidence.coverage.changedRows++;},/evidence_object_changed/],
    ['actual bytes',async f=>{await writeFile(f.saved.paths['FIELD_ENRICHMENT.json'],'{}');},/file_checksum/],
    ['symlink',async f=>{const file=f.saved.paths['FIELD_ENRICHMENT.json'],other=path.join(f.root,'other.json');await fs.rename(file,other);await fs.symlink(other,file);},/file_type/],
  ])await t.test(name,async t=>{const f=await fixture(t);await mutate(f);await assert.rejects(assertGeorgiaFieldCandidate(f.saved,f.replacement),pattern);});
});

test('self-consistent private hashes do not authorize missing, duplicated, reordered or foreign-source field witnesses',async t=>{
  for(const [name,change,pattern] of [
    ['missing record',e=>{e.records.pop();},/record_coverage/],
    ['duplicate record',e=>{e.records.splice(1,0,clone(e.records[0]));},/record_identity/],
    ['order changed',e=>{e.records.reverse();},/record_identity/],
    ['other source',e=>{e.records[0].record.sourceId='myauto_georgia_list';},/record_identity/],
    ['other canonical observation',e=>{e.records[0].record.observedAt='2026-12-06T06:00:00.000Z';},/record_observation/],
    ['other provider collection',e=>{e.records[0].record.provenance.providerCollectionSha256='d'.repeat(64);},/record_provenance/],
    ['incomplete page proof',e=>{delete e.records[0].record.provenance.rawRowSha256;},/record_provenance/],
    ['invented witness',e=>{e.records.find(r=>r.record.fields.mileageKm.status==='exact').record.fields.mileageKm.witness={kind:'guessed'};},/witness/],
    ['invented detail drive',e=>{e.records.find(r=>r.detailDrive).detailDrive.value='rwd';},/detail_drive_evidence/],
    ['field value changed',e=>{e.records.find(r=>r.record.id===id('970001')).record.fields.mileageKm.value=100;},/historical_witness|applied_field/],
    ['counts changed',e=>{e.coverage.changedRows++;},/record_coverage/],
    ['price preservation removed',e=>{e.invariants.cityLedgersPreserved=false;},/evidence_invariants/],
    ['source retimed',e=>{e.source.sourceObservedAt='2026-12-07T00:00:00.000Z';},/evidence_source/],
  ])await t.test(name,async t=>{const f=await fixture(t,g=>mutateEvidence(g,change));
    await assert.rejects(assertGeorgiaFieldCandidate(f.saved,f.replacement),pattern);});
});

test('inherited presentation, declared decisions and reader-index consistency are checked against actual data',async t=>{
  for(const [name,mutate,pattern] of [
    ['presentation retimed',async g=>{g.manifest.fieldEnrichment.inheritedPresentation.generationId=g.manifest.generationId;},/inherited_presentation/],
    ['presentation digest changed',async g=>{g.manifest.fieldEnrichment.inheritedPresentation.enrichmentSha256='e'.repeat(64);},/inherited_presentation/],
    ['parent receipt changed',async g=>{g.manifest.fieldEnrichment.parent.receiptSha256='e'.repeat(64);},/saved_parent/],
    ['false old-body conflict',async g=>mutateEvidence(g,e=>{e.records.find(r=>r.record.id===id('970004')).decisions.bodyType.fullValue='sedan';}),/existing_conflict/],
    ['false index conflict',async g=>mutateEvidence(g,e=>{e.records.find(r=>r.record.id===id('970005')).decisions.bodyType.indexValue='offroad';}),/index_conflict/],
    ['false preview conflict',async g=>mutateEvidence(g,e=>{e.records.find(r=>r.record.id===id('970007')).decisions.mileageKm.previewValue=123;}),/preview_conflict/],
    ['zero filter contract changed',async g=>{await fs.chmod(g.paths.query,0o600);const db=new DatabaseSync(g.paths.query);
      try{db.prepare('UPDATE cards SET mileage_filter=0 WHERE id=?').run(id('970001'));}finally{db.close();}await repin(g,'query');},/query_consistency/],
    ['body facet key drift',async g=>{await fs.chmod(g.paths.query,0o600);const db=new DatabaseSync(g.paths.query);
      try{db.prepare("UPDATE cards SET body_key='offroad' WHERE id=?").run(id('970001'));}finally{db.close();}await repin(g,'query');},/applied_index/],
  ])await t.test(name,async t=>{const f=await fixture(t,mutate);await assert.rejects(assertGeorgiaFieldCandidate(f.saved,f.replacement),pattern);});
});

test('authority loss and a file mutation during the final guard block verified candidate return',async t=>{
  for(const [name,guard,error] of [
    ['initial false',()=>async()=>false,/authority/],
    ['final lease loss',()=>{let checks=0;return async()=>{if(++checks===2)throw Error('synthetic lease lost');return true;};},/synthetic lease lost/],
    ['final file mutation',f=>{let checks=0;return async()=>{if(++checks===2)await fs.utimes(f.saved.paths['FIELD_ENRICHMENT.json'],new Date(0),new Date(0));return true;};},/saved_file_changed/],
  ])await t.test(name,async t=>{const f=await fixture(t);await assert.rejects(assertGeorgiaFieldCandidate(f.saved,f.replacement,{assertAuthority:guard(f)}),error);});
});

test('seller-only conflicts pass full restored proof on the accepted site and retain known gallery facts',async t=>{
  const serving='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
  const f=await fixture(t,null,{isolateConflicts:true,serving});
  assert.equal(f.saved.manifest.fieldEnrichment.policy,'georgia_conflicts_seller_only_v2');
  await assertGeorgiaFieldCandidate(f.saved,f.replacement);
  const row=f.saved.fieldEvidence.records.find(row=>row.record.id===id('970007'));
  assert.equal(row.decisions.mileageKm.outcome,'retained_preview_conflict');
  assert.ok(row.conflictParameters);
});
