import {buildGeorgiaRowKeys} from './georgia-query-index.mjs';
import * as acceptedGeorgiaHost from './catalog-budget-recovery-accepted-scope.mjs';
import {conflictFields,conflictPolicy,isSellerOnly,verifyNoQuote} from './georgia-conflict-price.mjs';
import {isGeorgiaGalleryProfile,GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from './georgia-gallery-code-scope.mjs';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserGenerationRoot} from './parser-market-private-storage.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF,georgiaFilterBindingReady} from './georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from './japan-shared-links-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from './georgia-recommendations-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from './japan-drive-code-scope.mjs';
import {GEORGIA_FIELD_CONTEXT_SHA256,GEORGIA_BODY_CONTEXT_SHA256} from './georgia-saved-field-values.mjs';
import {isGeorgiaFieldPresentationParent,readGeorgiaFieldJournals} from './georgia-field-generation.mjs';
import {JAPAN_NATIONAL_RUNTIME as CATALOG_RECOVERY_RUNTIME,
  japanNationalReleaseBindingReady as catalogRecoveryReleaseBindingReady} from './catalog-recovery-scope.mjs';

export const GEORGIA_FIELD_INSTALL_OPERATION='install-georgia-saved-fields-v1';
export const GEORGIA_FIELD_INSTALL_PLAN='.github/operations/catalog-next/georgia-field-install-plan.json';
const model=parserMarketStateModel('georgia'),SHA=/^[a-f0-9]{64}$/,AUTO='autopapa_georgia_open';
const need=(value,code)=>{if(!value)throw Error('georgia_field_install_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const same=(a,b)=>model.digest(a)===model.digest(b),object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const natural=value=>Number.isSafeInteger(value)&&value>=0,positive=value=>natural(value)&&value>0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const empty=value=>value===undefined||value===null||value==='';
const freeze=value=>{if(object(value)||Array.isArray(value)){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const reviewedServingRuntime=runtime=>georgiaFilterBindingReady()&&(runtime===GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha
  ||japanSharedLinksBindingReady()&&JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.retainedRuntime===GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha
    &&(runtime===JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha
      ||georgiaRecommendationsBindingReady()&&GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.retainedRuntime===JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha
        &&(runtime===GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha
          ||georgiaGalleryBindingReady()&&GEORGIA_GALLERY_EXACT_SOURCE_PROOF.retainedRuntime===GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha
            &&runtime===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.runtimeSha
          ||japanDriveBindingReady()&&JAPAN_DRIVE_EXACT_SOURCE_PROOF.retainedRuntime===GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha
            &&runtime===JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha)))
  ||catalogRecoveryReleaseBindingReady()&&runtime===CATALOG_RECOVERY_RUNTIME
  ||runtime===acceptedGeorgiaHost.JAPAN_NATIONAL_RUNTIME&&acceptedGeorgiaHost.japanNationalReleaseBindingReady();
const referenceFields=['generationId','manifestSha256','owner','pricingAsOf','receiptSha256','runtimeSha','sourceObservedAt','sourceReceiptSha256','sourceRoot'];
const retainedFields=['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'];
const FIELDS=['mileageKm','bodyType','transmission','drive','powerHp'],STATUSES=['exact','missing','ambiguous','conflict'];
const OUTCOMES=['filled','already_equal','retained_existing_conflict','retained_index_conflict','retained_preview_conflict'];
const KEYS={bodyType:'body_key',transmission:'transmission_key',drive:'drive_key',powerHp:'filter_power_hp'};
const VALUES={bodyType:['suv','offroad','sedan','hatchback','wagon','minivan','coupe','convertible','pickup','van'],
  transmission:['automatic','manual','cvt','dct'],drive:['fwd','rwd','awd']};
const invariantFlags=['sourceFilesPreserved','pricingInputsPreserved','cityLedgersPreserved','calculationsPreserved','monetaryFieldsPreserved',
  'galleriesPreserved','existingPowerFieldsPreserved','sourceConfirmedPowerOnly','canonicalOrderPreserved','mileageZeroFilterSemanticsPreserved'];
const enrichmentFlags=['monetaryFieldsPreserved','cityLedgersPreserved','sourceAndPricingDatesPreserved','galleriesPreserved','pricingInputsPreserved'];
export const GEORGIA_FIELD_INSTALL_PREVIOUS=freeze({generationId:'gen_georgia_50884504705_1',
  manifestSha256:'0b951cc815040151cbde0e553f77cccfa410cde3f7f1b00cde55abac314b72d1',sourceObservedAt:'2026-12-21T23:53:11.760Z',
  pricingAsOf:'2026-12-22T00:17:32.368Z',sourceRoot:'catalog/market-rebuild/v1/georgia/runs/50884504705/1/source/',
  receiptSha256:'08298d5d70db568f7cb34e9ace03e805298267acafc3e25c7f3f3144e12f696b',runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  sourceReceiptSha256:'1d0edd50a5c66e6b3fddb8fde333ffb6ceb5b4a96384a39f07adf54e41070adc',
  owner:{runId:'50884504705',attempt:'1',revision:'b97159c7eb674bf7c04f5e0dc3da0251cf8dcb26'}});

function replacementReferences(value){
  need(value?.previous!==null&&value?.candidate!==null,'unarmed');
  const previous=model.validateReference(value?.previous),candidate=model.validateReference(value?.candidate);
  need(exact(previous,referenceFields)&&exact(candidate,referenceFields)&&retainedFields.every(key=>candidate[key]===previous[key])
    &&candidate.generationId!==previous.generationId&&candidate.manifestSha256!==previous.manifestSha256
    &&candidate.receiptSha256!==previous.receiptSha256&&candidate.owner.runId!==previous.owner.runId,'reference');
  return {previous,candidate};
}
/** Only this reviewed actual predecessor and the bound C7/J1/drive serving chain may
 * arm the operation. A saved candidate is never selected by marker payload. */
export function validateGeorgiaFieldInstallPlan(value,{plan,preparationPlan}={}){
  need(exact(value,['version','kind','market','previous','candidate','servingRuntimeSha'])&&value.version===1
    &&value.kind==='georgia-saved-field-install-v1'&&value.market==='georgia'
    &&reviewedServingRuntime(value.servingRuntimeSha)
    &&plan?.market==='georgia'&&plan.runtimeSha==='21abbc5081cfda6175d237fd3a3b11c0d6b7194b'
    &&preparationPlan?.runtimeSha===GEORGIA_FIELD_INSTALL_PREVIOUS.runtimeSha,'plan');
  const references=replacementReferences(value);need(same(references.previous,GEORGIA_FIELD_INSTALL_PREVIOUS),'previous_reference');
  return freeze(structuredClone({...value,...references}));
}
export async function readGeorgiaFieldInstallPlan({root,plan,preparationPlan}){
  const filename=path.join(root,GEORGIA_FIELD_INSTALL_PLAN),before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=32768,'plan_file');
  const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
  need(before.dev===after.dev&&before.ino===after.ino&&before.size===after.size&&before.mtimeMs===after.mtimeMs
    &&before.ctimeMs===after.ctimeMs&&bytes.length===before.size,'plan_changed');
  return validateGeorgiaFieldInstallPlan(JSON.parse(bytes),{plan,preparationPlan});
}
const identitySame=(a,b)=>a.ino===b.ino&&a.dev===b.dev&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
async function sealed(filename,pin){
  need(typeof filename==='string'&&path.isAbsolute(filename)&&path.normalize(filename)===filename
    &&exact(pin,['name','bytes','sha256'])&&path.basename(filename)===pin.name&&natural(pin.bytes)&&SHA.test(pin.sha256??''),'file_descriptor');
  const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
  const sum=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(filename)){sum.update(chunk);bytes+=chunk.length;}
  need(bytes===pin.bytes&&sum.digest('hex')===pin.sha256&&identitySame(before,await fs.lstat(filename)),'file_checksum');return before;
}
function checkedWitness(witness,field,value,{observedOnly=false}={}){
  need(object(witness),'field_witness');
  if(witness.kind==='historical_parser_fact'){
    const extra=Object.hasOwn(witness,'corroboratingSavedCard');
    need(!observedOnly&&field!=='drive'&&exact(witness,['kind','field','originalValue',...(extra?['corroboratingSavedCard']:[])])
      &&witness.field===field&&(['mileageKm','powerHp'].includes(field)?witness.originalValue===value:
        typeof witness.originalValue==='string'&&witness.originalValue.trim().toLowerCase()===value),'historical_witness');
    if(extra)checkedWitness(witness.corroboratingSavedCard,field,value,{observedOnly:true});return;
  }
  need(Array.isArray(witness.path)&&witness.path.length>0&&witness.path.every(natural),'witness_path');
  if(witness.kind==='autopapa_saved_card_primary_km_v1'){
    const number=token=>typeof token==='string'&&/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?: \d{3})+)$/.test(token)
      &&Number.isSafeInteger(Number(token.replaceAll(' ','')))?Number(token.replaceAll(' ','')):null;
    need(field==='mileageKm'&&exact(witness,['kind','layoutEvidenceSha256','path','primary','secondary','conversion'])
      &&witness.layoutEvidenceSha256===GEORGIA_FIELD_CONTEXT_SHA256&&witness.conversion===null
      &&exact(witness.primary,['numberToken','unit'])&&number(witness.primary.numberToken)===value
      &&/^K\.\s*km$/i.test(witness.primary.unit??'')
      &&(witness.secondary===null||exact(witness.secondary,['numberToken','unit','role'])
        &&number(witness.secondary.numberToken)!==null&&/^Miles?$/i.test(witness.secondary.unit??'')
        &&witness.secondary.role==='source_display_only'),'mileage_witness');
  }else if(witness.kind==='autopapa_saved_card_body_badge_v1'){
    need(field==='bodyType'&&value!=='offroad'
      &&exact(witness,['kind','layoutEvidenceSha256','path','originalToken','separateFromCanonicalTitleLink'])
      &&witness.layoutEvidenceSha256===GEORGIA_BODY_CONTEXT_SHA256&&witness.separateFromCanonicalTitleLink===true
      &&typeof witness.originalToken==='string'&&witness.originalToken.toLowerCase()===value,'body_witness');
  }else need(field==='transmission'&&witness.kind==='autopapa_saved_card_transmission_v1'
    &&exact(witness,['kind','layoutEvidenceSha256','path','originalToken'])&&witness.layoutEvidenceSha256===GEORGIA_FIELD_CONTEXT_SHA256
    &&typeof witness.originalToken==='string'&&witness.originalToken.toLowerCase()===value,'transmission_witness');
}
function checkedFact(fact,field){
  need(exact(fact,['status','value','witness'])&&STATUSES.includes(fact.status),'field_fact');
  if(fact.status==='exact'){
    need(field==='mileageKm'?typeof fact.value==='number'&&Number.isFinite(fact.value)&&fact.value>=0:
      field==='powerHp'?typeof fact.value==='number'&&Number.isFinite(fact.value)&&fact.value>0&&fact.value<=2500:VALUES[field].includes(fact.value),'field_value');
    checkedWitness(fact.witness,field,fact.value);
  }
  else need(fact.value===null&&fact.witness===null,'unknown_value');
}
function checkedDecision(decision,fact,field,{full,projection,card,labels}){
  need(object(decision)&&typeof decision.outcome==='string','field_decision');
  if(fact.status!=='exact'){
    need(exact(decision,['outcome'])&&decision.outcome==='source_'+fact.status,'unknown_decision');return;
  }
  const outcome=decision.outcome,key=KEYS[field];need(OUTCOMES.includes(outcome),'field_decision');
  if(outcome==='filled'||outcome==='already_equal'){
    need(exact(decision,['outcome','fullChanged','projectionChanged','indexChanged'])
      &&['fullChanged','projectionChanged','indexChanged'].every(name=>typeof decision[name]==='boolean')
      &&(outcome==='filled'?decision.fullChanged||decision.projectionChanged||decision.indexChanged:
        !decision.fullChanged&&!decision.projectionChanged&&!decision.indexChanged)
      &&full[field]===fact.value&&projection[field]===fact.value,'applied_field');
    if(key&&card)need(card[key]===fact.value&&(field==='powerHp'||labels[field]===fact.value),'applied_index');
    need(!decision.indexChanged||Boolean(key&&card),'index_decision');
  }else if(outcome==='retained_existing_conflict'){
    need(exact(decision,['outcome','fullValue','projectionValue'])&&same(decision.fullValue,full[field]??null)
      &&same(decision.projectionValue,projection[field]??null)
      &&(!empty(full[field])&&full[field]!==fact.value||!empty(projection[field])&&projection[field]!==fact.value),'existing_conflict');
  }else if(outcome==='retained_index_conflict'){
    need(exact(decision,['outcome','indexValue'])&&key&&card&&!empty(card[key])&&card[key]!==fact.value
      &&decision.indexValue===card[key]&&(empty(full[field])||full[field]===fact.value)
      &&(empty(projection[field])||projection[field]===fact.value),'index_conflict');
  }else{
    const conflicting=[full.savedCalculationPreview?.parameters,projection.savedCalculationPreview?.parameters]
      .find(value=>object(value)&&Object.hasOwn(value,field)&&value[field]!==fact.value);
    need(exact(decision,['outcome','previewValue'])&&conflicting&&same(decision.previewValue,conflicting[field]??null),'preview_conflict');
  }
}

/** Verify restored private data against an already reviewed replacement.
 * Native authorization is the strict plan reader above; this verifier checks
 * its sealed candidate bytes without source/FX/host/state-write capabilities.
 * Private evidence is never emitted. Every record is checked, with authority
 * renewed in bounded batches rather than a remote read for each vehicle. */
export async function assertGeorgiaFieldCandidate(saved,replacement,{assertAuthority=async()=>{}}={}){
  need(replacement?.version===1&&replacement.kind==='georgia-saved-field-install-v1'&&replacement.market==='georgia'
    &&reviewedServingRuntime(replacement.servingRuntimeSha),'replacement');
  return verifySavedFieldArchive(saved,replacementReferences(replacement),{assertAuthority});
}

// Revalidate the immutable bytes of an already accepted field generation.
// This has no installation authority and never selects a serving runtime.
export async function verifySavedFieldArchive(saved,references,{assertAuthority}){
  const {previous,candidate}=replacementReferences(references),manifest=saved?.manifest,receipt=saved?.receipt;
  need(saved&&same(saved.reference,candidate)&&manifest?.generationId===candidate.generationId
    &&manifest.kind==='georgia-local-generation-v1'&&manifest.market==='georgia'&&manifest.minimumYear===2015
    &&manifest.pricingRuntimeSha===previous.runtimeSha&&manifest.sourceObservedAt===previous.sourceObservedAt
    &&manifest.pricingAsOf===previous.pricingAsOf&&natural(manifest.sourceRows)&&natural(manifest.rows)
    &&manifest.rows<=manifest.sourceRows,'saved_reference');
  need(object(receipt)&&digest(receipt)===candidate.receiptSha256&&receipt.version===1&&receipt.kind==='georgia-private-generation-v1'
    &&receipt.market==='georgia'&&same(receipt.owner,candidate.owner)&&receipt.published===false
    &&receipt.liveCatalogWrites===0&&receipt.deletions===0&&Array.isArray(receipt.files)
    &&receipt.root===parserGenerationRoot('georgia',candidate.owner)
    &&new Set(receipt.files.map(value=>value.name)).size===receipt.files.length
    &&receipt.binding?.market==='georgia'&&receipt.binding.sourceDescriptorSha256===manifest.files?.source?.sha256
    &&receipt.binding?.generationId===candidate.generationId&&receipt.binding.generationManifestSha256===candidate.manifestSha256
    &&receipt.binding.runtimeSha===candidate.runtimeSha,'saved_receipt');
  const expectedNames=[...Object.values(manifest.files??{}).map(pin=>pin.name),'GENERATION.json','PRICING_CONTEXT.tar.gz'].sort();
  need(same(receipt.files.map(pin=>pin.name).sort(),expectedNames),'saved_file_set');
  const value=manifest.fieldEnrichment,source=manifest.source,isolating=value?.policy===conflictPolicy;
  const preserved=key=>!(isolating&&['monetaryFieldsPreserved','cityLedgersPreserved','calculationsPreserved'].includes(key));
  need(exact(value,['version','kind','parent','evidence','sourceDescriptorSha256','providerCollectionSha256','policy','inheritedPresentation',...enrichmentFlags])
    &&value.version===1&&value.kind==='georgia-saved-field-derivative-v1'&&(isolating||value.policy==='fill_missing_preserve_existing_v1')
    &&same(value.parent,{generationId:previous.generationId,manifestSha256:previous.manifestSha256,receiptSha256:previous.receiptSha256})
    &&enrichmentFlags.every(key=>value[key]===preserved(key))&&same(value.evidence,manifest.files?.fieldEnrichment),'saved_parent');
  need(source?.version===2&&source.kind==='georgia-provider-preserving-source-v2'&&source.sourceRoot===previous.sourceRoot
    &&source.sourceCollectionSha===previous.sourceReceiptSha256&&source.sourceObservedAt===previous.sourceObservedAt
    &&source.sourceCount===manifest.sourceRows&&source.providerReferences?.length===1
    &&source.providerReferences[0].sourceId===AUTO&&source.providerReferences[0].collectionSha256===value.providerCollectionSha256
    &&value.sourceDescriptorSha256===manifest.files?.source?.sha256,'saved_source');
  const presentation=manifest.presentationEnrichment,inherited=value.inheritedPresentation;
  if(presentation){
    const optional=['gallerySource','retainedGallerySource'].filter(key=>Object.hasOwn(manifest.files,key));
    need(isGeorgiaFieldPresentationParent({manifest,parentManifestSha256:previous.manifestSha256,
      expectedGenerationId:previous.generationId})
      &&exact(inherited,['generationId','manifestSha256','enrichmentSha256','evidence',...optional])
      &&inherited.generationId===previous.generationId&&inherited.manifestSha256===previous.manifestSha256
      &&inherited.enrichmentSha256===digest(presentation)&&same(inherited.evidence,manifest.files.presentation)
      &&optional.every(key=>same(inherited[key],manifest.files[key])),'inherited_presentation');
  }else need(inherited===null&&!manifest.files?.presentation,'inherited_presentation');
  const check=async()=>need(await assertAuthority()!==false,'authority');await check();
  const identities=new Map(),selected={manifest:'GENERATION.json',source:'SOURCE.json',details:'details.sqlite',query:'query.sqlite',fieldEnrichment:'FIELD_ENRICHMENT.json'};
  if(manifest.files.gallerySource)selected.gallerySource='GALLERY_SOURCE.ndjson';
  if(manifest.files.retainedGallerySource)selected.retainedGallerySource='RETAINED_GALLERY_SOURCE.ndjson';
  for(const [key,name] of Object.entries(selected)){
    const receiptPin=receipt.files.find(pin=>pin.name===name);need(receiptPin,'saved_file');
    const pin={name,bytes:receiptPin.bytes,sha256:receiptPin.sha256};
    need(key==='manifest'?pin.sha256===candidate.manifestSha256:same(pin,manifest.files[key]),'saved_file_binding');
    const filename=saved.paths?.[name];identities.set(filename,await sealed(filename,pin));
  }
  const fieldPath=saved.paths['FIELD_ENRICHMENT.json'];need(manifest.files.fieldEnrichment.bytes>0,'evidence_size');
  const actualManifest=JSON.parse(await fs.readFile(saved.paths['GENERATION.json'],'utf8')),
    actualSource=JSON.parse(await fs.readFile(saved.paths['SOURCE.json'],'utf8')),evidence=JSON.parse(await fs.readFile(fieldPath,'utf8'));
  need(same(actualManifest,manifest)&&same(actualSource,source),'saved_object_changed');
  if(saved.fieldEvidence!==undefined)need(same(saved.fieldEvidence,evidence),'evidence_object_changed');
  need(exact(evidence,['version','kind','market','generationId','parent','source','policy','fields','coverage','records','invariants','published'])
    &&evidence.version===1&&evidence.kind==='georgia-saved-field-evidence-v1'&&evidence.market==='georgia'
    &&evidence.generationId===candidate.generationId&&same(evidence.parent,previous)&&evidence.policy===value.policy
    &&same(evidence.fields,FIELDS)&&evidence.published===false&&Array.isArray(evidence.records),'evidence_identity');
  need(exact(evidence.source,['sourceDescriptorSha256','sourceCollectionSha256','providerCollectionSha256','sourceObservedAt'])
    &&evidence.source.sourceDescriptorSha256===manifest.files.source.sha256&&evidence.source.sourceCollectionSha256===source.sourceCollectionSha
    &&evidence.source.providerCollectionSha256===value.providerCollectionSha256&&evidence.source.sourceObservedAt===previous.sourceObservedAt,'evidence_source');
  const invariants=evidence.invariants;
  need(exact(invariants,['sourceObservedAt','pricingAsOf','pricingRuntimeSha','frozenPricesSha256','sourceRows','admittedRows',...invariantFlags])
    &&invariantFlags.every(key=>invariants[key]===preserved(key))&&invariants.sourceObservedAt===previous.sourceObservedAt
    &&invariants.pricingAsOf===previous.pricingAsOf&&invariants.pricingRuntimeSha===previous.runtimeSha
    &&invariants.frozenPricesSha256===manifest.queryIndex?.frozenPricesSha256&&invariants.sourceRows===manifest.sourceRows
    &&invariants.admittedRows===manifest.rows,'evidence_invariants');
  const db=new DatabaseSync(saved.paths['details.sqlite'],{readOnly:true,allowExtension:false}),
    query=new DatabaseSync(saved.paths['query.sqlite'],{readOnly:true,allowExtension:false});
  try{
    for(const database of [db,query]){database.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
      need(database.prepare('PRAGMA integrity_check').get().integrity_check==='ok','sqlite_integrity');}
    need(db.prepare('SELECT COUNT(*) n FROM offers').get().n===manifest.sourceRows
      &&db.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=1').get().n===manifest.rows
      &&query.prepare('SELECT COUNT(*) n FROM cards').get().n===manifest.rows,'row_cardinality');
    const metadata=JSON.parse(query.prepare("SELECT value FROM metadata WHERE key='manifest'").get().value);
    need(same({...metadata,file:manifest.files.query},manifest.queryIndex)&&metadata.binding.generationId===candidate.generationId,'query_binding');
    const getOffer=db.prepare('SELECT * FROM offers WHERE id=?'),getCard=query.prepare('SELECT * FROM cards WHERE id=?'),
      getPayload=query.prepare('SELECT * FROM card_payloads WHERE id=?'),getLabels=query.prepare('SELECT * FROM facet_labels WHERE id=?');
    const expected=new Map();for(const saved of db.prepare('SELECT id,full_json,full_sha256 FROM offers').iterate()){
      need(hash(saved.full_json)===saved.full_sha256,'detail_checksum');const full=JSON.parse(saved.full_json);
      need(full.id===saved.id&&['autopapa_georgia_open','myauto_georgia_list'].includes(full.sourceId),'detail_identity');
      if(full.sourceId===AUTO)expected.set(saved.id,{sourceOfferId:full.sourceOfferId,sourceUrl:full.operational?.sourceUrl});
    }
    const detailJournal=await readGeorgiaFieldJournals(manifest.files,saved.paths,expected);
    const counts={eligibleRows:expected.size,verifiedRows:0,changedRows:0,unchangedRows:0,
      parentPreviewFields:Object.fromEntries(FIELDS.map(field=>[field,{absent:0,explicitNull:0,nonNull:0}])),
      fields:Object.fromEntries(FIELDS.map(field=>[field,Object.fromEntries([...STATUSES,...OUTCOMES].map(key=>[key,0]))]))};
    const seen=new Set();let previousId='';
    let manualCount=0;
    for(const summary of evidence.records){
      const manual=isolating&&conflictFields(summary.decisions).length>0;
      need(exact(summary,['record','detailDrive','detailPowerHp','decisions','hashes',...(manual?['conflictParameters']:[])]),'record_summary');const record=summary.record;
      need(exact(record,['version','kind','sourceId','sourceOfferId','id','sourceUrl','observedAt','provenance','fields'])
        &&record.version===1&&record.kind==='georgia-verified-saved-field-record-v1'&&record.sourceId===AUTO
        &&typeof record.sourceOfferId==='string'&&/^[1-9]\d{4,31}$/.test(record.sourceOfferId)
        &&record.id===hash(AUTO+':'+record.sourceOfferId).slice(0,24)&&expected.has(record.id)&&!seen.has(record.id)
        &&record.id>previousId,'record_identity');seen.add(record.id);previousId=record.id;
      const row=getOffer.get(record.id),full=JSON.parse(row.full_json),projection=JSON.parse(row.projection_json),
        card=getCard.get(record.id),payload=getPayload.get(record.id),labels=getLabels.get(record.id),pins=summary.hashes;
      need(full.sourceId===AUTO&&full.sourceOfferId===record.sourceOfferId&&projection.id===record.id
        &&hash(row.projection_json)===row.projection_sha256&&Boolean(card)===(row.admitted===1)
        &&exact(pins,['previousFull','previousProjection','full','projection'])&&Object.values(pins).every(value=>SHA.test(value??''))
        &&pins.full===row.full_sha256&&pins.projection===row.projection_sha256,'record_hashes');
      need(typeof record.sourceUrl==='string'&&record.sourceUrl===full.operational?.sourceUrl&&iso(record.observedAt)
        &&record.observedAt===full.operational?.savedSourceObservedAt&&record.observedAt>=source.sourceStartedAt
        &&record.observedAt<=source.sourceObservedAt,'record_observation');
      const provenance=record.provenance;
      need(exact(provenance,['providerCollectionSha256','sequence','sourcePageNumber','receiptSha256','rawSha256','rawRowSha256','rawCardSha256'])
        &&provenance.providerCollectionSha256===value.providerCollectionSha256&&positive(provenance.sequence)&&positive(provenance.sourcePageNumber)
        &&['receiptSha256','rawSha256','rawRowSha256','rawCardSha256'].every(key=>SHA.test(provenance[key]??'')),'record_provenance');
      if(manual){
        manualCount++;
        need(isSellerOnly(full)&&isSellerOnly(projection)&&Array.isArray(summary.conflictParameters)
          &&summary.conflictParameters.length===2&&summary.conflictParameters.every(p=>object(p)&&Object.keys(p).every(k=>FIELDS.includes(k))),'conflict_snapshot');
        verifyNoQuote(db,query,record.id,manifest.cityKeys,Boolean(card));
      }
      const originalFull=manual?{...full,savedCalculationPreview:{parameters:summary.conflictParameters[0]}}:full;
      const originalProjection=manual?{...projection,savedCalculationPreview:{parameters:summary.conflictParameters[1]}}:projection;
      need(exact(record.fields,FIELDS)&&exact(summary.decisions,FIELDS),'record_fields');
      const detailDrive=detailJournal.drives.get(record.id)??null,detailPowerHp=detailJournal.powers.get(record.id)??null;
      need(same(summary.detailDrive,detailDrive),'detail_drive_evidence');
      need(same(summary.detailPowerHp,detailPowerHp),'detail_power_evidence');
      if(detailDrive&&record.fields.drive.status==='exact')need(record.fields.drive.value===detailDrive.value,'detail_drive_conflict');
      if(detailPowerHp&&record.fields.powerHp.status==='exact')need(record.fields.powerHp.value===detailPowerHp.value,'detail_power_conflict');
      for(const field of FIELDS){const fact=record.fields[field],decision=summary.decisions[field];checkedFact(fact,field);
        const detail=field==='drive'?detailDrive:field==='powerHp'?detailPowerHp:null,
          appliedFact=detail&&fact.status==='missing'?{status:'exact',value:detail.value}:fact;
        checkedDecision(decision,appliedFact,field,{full:originalFull,projection:originalProjection,card,labels});counts.fields[field][fact.status]++;
        if(OUTCOMES.includes(decision.outcome))counts.fields[field][decision.outcome]++;
        const parameters=originalFull.savedCalculationPreview?.parameters;
        counts.parentPreviewFields[field][!object(parameters)||!Object.hasOwn(parameters,field)?'absent':parameters[field]===null?'explicitNull':'nonNull']++;
      }
      const decisions=Object.values(summary.decisions),fullChanged=manual||decisions.some(row=>row.fullChanged),projectionChanged=manual||decisions.some(row=>row.projectionChanged);
      need(fullChanged?(pins.previousFull!==pins.full):pins.previousFull===pins.full,'full_change_proof');
      need(projectionChanged?(pins.previousProjection!==pins.projection):pins.previousProjection===pins.projection,'projection_change_proof');
      if(card){const locator=JSON.parse(payload.locator_json),mileage=projection.mileageKm;
        need(payload.projection_json===row.projection_json&&locator.version===1&&locator.id===record.id&&locator.file==='details.sqlite'
          &&locator.sha256===pins.full&&card.mileage_filter===(typeof mileage==='number'&&mileage>0?mileage:null)
          &&card.mileage_sort===(typeof mileage==='number'&&mileage>=0?mileage:null),'query_consistency');
        // Exact applied fields write the source hp directly. Untouched keys retain the catalog's kW / hybrid semantics.
        const expectedPower=['filled','already_equal'].includes(summary.decisions.powerHp.outcome)
          ?projection.powerHp:buildGeorgiaRowKeys(projection).filterPowerHp;
        need(card.filter_power_hp===expectedPower,'query_power_consistency');}
      counts.verifiedRows++;if(manual||decisions.some(row=>row.outcome==='filled'))counts.changedRows++;else counts.unchangedRows++;
      if(seen.size%250===0)await check();
    }
    need((manualCount>0)===isolating&&seen.size===expected.size&&expected.size===source.providers?.[0]?.sourceCount&&same(evidence.coverage,counts),'record_coverage');
    await check();
    for(const [filename,identity] of identities)need(identitySame(identity,await fs.lstat(filename)),'saved_file_changed');
    return saved;
  }finally{db.close();query.close();}
}
