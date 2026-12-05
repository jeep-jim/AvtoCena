import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {createUaeSourceIdentity,UAE_SOURCE_SCOPE,uaeSourceRoot} from './uae-contract.mjs';

export const auditNeed=(value,code)=>{if(!value)throw Error('uae_pricing_audit_'+code);};
export const auditHash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const auditDigest=value=>auditHash(JSON.stringify(value));
export const UAE_AUDIT_PIN=Object.freeze({
  owner:Object.freeze({runId:'47459875082',attempt:'1',revision:'05f7c4603119614b05bd74c6a974f52e2cd0b15a'}),
  generationId:'gen_uae_47459875082_1',
  manifestSha256:'c60ca4178f61e818d9208b5e345bd34cf2a0641da01473e9ae2abc48ba5e27f0',
  runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  runtimeTree:'7cd6380a11f4daf812974b06b44cc3aa0cb81248',
  archiveReceiptSha256:'2d1a1bdd6c8a0dea150dd6ea9351f26acc8536313c9332fe84d05b6adfc67ea8',
  pages:1430,sourceRows:28599,rows:28597,
});
export const UAE_AUDIT_FILES=Object.freeze(['GENERATION.json','SOURCE.json','DISPOSITIONS.ndjson',
  'RECONCILIATION.json','RUNTIME_CONTEXT.json','FX_RECEIPT.json','encyclopedia.json','editorial.json',
  'uae-market.json','exchange-rates.json']);
export const UAE_AUDIT_MARKER='.github/market-runs/catalog-next-uae-pricing-audit.json';
export const UAE_AUDIT_OPERATION='audit-uae-first-prepared-pricing';
export const UAE_AUDIT_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-uae-pricing-audit.yml@refs/heads/main';
export const UAE_AUDIT_IDENTITY=createUaeSourceIdentity({runId:UAE_AUDIT_PIN.owner.runId,
  attempt:UAE_AUDIT_PIN.owner.attempt,producerSha:UAE_AUDIT_PIN.owner.revision,scope:UAE_SOURCE_SCOPE});
export const UAE_AUDIT_SOURCE_REFERENCE=Object.freeze({version:1,kind:'uae-complete-source-reuse-v1',
  identity:UAE_AUDIT_IDENTITY,archiveReceiptSha256:UAE_AUDIT_PIN.archiveReceiptSha256,
  pages:UAE_AUDIT_PIN.pages,count:UAE_AUDIT_PIN.sourceRows});
export const UAE_AUDIT_GENERATION_ROOT=`catalog/market-rebuild/v1/uae/runs/${UAE_AUDIT_PIN.owner.runId}/1/generation/`;
const SHA=/^[a-f0-9]{64}$/;

/** The immutable-generation receipt comes only from the validated first intent.
 * No caller can supply another generation, receipt, owner or source identity. */
export function validateUaeAuditIntent(observation){
  const intent=observation?.value,candidate=intent?.candidate,pin=UAE_AUDIT_PIN;
  auditNeed(observation?.found===true&&intent?.kind==='uae-intent-v1'&&intent.status==='prepared'
    &&intent.transition==='publish'&&isDeepStrictEqual(intent.owner,pin.owner)
    &&intent.previous?.found===false&&candidate?.generationId===pin.generationId
    &&candidate.manifestSha256===pin.manifestSha256&&candidate.runtimeSha===pin.runtimeSha
    &&isDeepStrictEqual(candidate.owner,pin.owner)&&candidate.sourceRoot===uaeSourceRoot(UAE_AUDIT_IDENTITY)
    &&SHA.test(candidate.receiptSha256??'')&&SHA.test(candidate.sourceReceiptSha256??''),'intent_pin');
  return structuredClone(candidate);
}

export function selectedGenerationKeys(bytes,candidate){
  auditNeed(Buffer.isBuffer(bytes)&&auditHash(bytes)===candidate.receiptSha256,'generation_receipt_hash');
  let receipt;try{receipt=JSON.parse(bytes);}catch{auditNeed(false,'generation_receipt_json');}
  auditNeed(receipt.version===1&&receipt.kind==='uae-private-generation-v1'&&receipt.market==='uae'
    &&receipt.root===UAE_AUDIT_GENERATION_ROOT.slice(0,-1)&&isDeepStrictEqual(receipt.owner,UAE_AUDIT_PIN.owner)
    &&receipt.binding?.runtimeSha===UAE_AUDIT_PIN.runtimeSha
    &&receipt.binding?.generationId===UAE_AUDIT_PIN.generationId
    &&receipt.binding?.generationManifestSha256===UAE_AUDIT_PIN.manifestSha256
    &&receipt.published===false&&receipt.liveCatalogWrites===0&&receipt.deletions===0
    &&Array.isArray(receipt.files)&&new Set(receipt.files.map(f=>f.name)).size===receipt.files.length,'generation_receipt_pin');
  const keys=[];
  for(const name of UAE_AUDIT_FILES){
    const file=receipt.files.find(f=>f.name===name);
    auditNeed(file&&Number.isSafeInteger(file.bytes)&&file.bytes>0&&SHA.test(file.sha256??'')
      &&Array.isArray(file.parts)&&file.parts.length===Math.ceil(file.bytes/(8*1024**2)),'selected_file');
    file.parts.forEach((part,index)=>{
      auditNeed(SHA.test(part.sha256??'')&&part.key===`${UAE_AUDIT_GENERATION_ROOT}files/${name}/${index}-${part.sha256}`,'selected_part');
      keys.push(part.key);
    });
  }
  return {receipt,keys};
}

export const SPEC_FIELDS=Object.freeze(['year','fuelPowertrain','engineCc','powerHp','certifiedPower']);
const STATES=['exact','ambiguous','conflict','missing','not_applicable'];
const RAW_FIELDS=['year','price','currency','mark','model','configuration','complectation','engine_type',
  'engine_volume','engine_cc','displacement','horsepower','power','power_hp','power_kw','body_type',
  'transmission_type','drive_type','km_age'];
const PROOF_FIELDS=['fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','power30MinKw'];
const METHODS=['exact_trim','technical_identity','specification_consensus','absent','other'];
const REASONS=['review_knowledge_variant','unidentified_knowledge_variant','explicit_semantic_conflict',
  'explicit_semantic_ambiguity','valid_source_year','year_missing_or_invalid','fuel_powertrain_mismatch',
  'fuel_or_powertrain_missing','unclassified_field_provenance','usable_fuel_powertrain',
  'electric_with_engine_displacement','electric_vehicle','engine_cc_missing','usable_engine_cc',
  'non_exact_power_provenance','peak_power_missing','usable_peak_power','combustion_vehicle',
  'bound_astra_30min_certificate','certified_30min_power_missing','non_exact_certified_power_provenance',
  'usable_certified_30min_power','other_runtime_reason'];
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const present=v=>v!==undefined&&v!==null&&!(typeof v==='string'&&v.trim()==='');
const histogram=keys=>Object.fromEntries(keys.map(k=>[k,0]));

/** All identities and source values stay inside the audit. Output keys are
 * fixed source-field labels or reviewed runtime reason categories, never values. */
export async function auditUaeSavedPricingInputs({source,dispositions,editorial,encyclopedia,reconciliation,
  adapter,deadlineAt,clock=Date.now,onProgress=async()=>{}}){
  const pin=UAE_AUDIT_PIN;
  auditNeed(isDeepStrictEqual(source.identity,UAE_AUDIT_IDENTITY)&&source.complete.pages===pin.pages
    &&source.complete.count===pin.sourceRows&&typeof source.rows==='function'
    &&typeof source.assertComplete==='function'&&dispositions instanceof Map,'saved_inputs');
  auditNeed(typeof adapter?.inspect==='function'&&Number.isSafeInteger(deadlineAt),'adapter');
  const m={version:1,kind:'uae-saved-pricing-input-metrics-v1',scope:'all_source_rows_and_admitted_prepricing_inputs',
    rows:0,uniqueRows:0,dispositionMatches:0,admittedRows:0,excludedRows:0,identicalDuplicateRows:0,
    exclusions:histogram(['editorial_hidden','source_withdrawn','publication_withdrawn','reviewed_duplicate','other']),
    sourceFields:Object.fromEntries(RAW_FIELDS.map(k=>[k,histogram(['missing','number','string','other'])])),
    sourcePrice:histogram(['missing','positive','zero','negative','nonfinite_or_other']),
    currency:histogram(['aed','missing','other']),
    modelCoverage:histogram(['model_absent','annual_absent','annual_present_no_exact_trim','exact_trim_listed']),
    identityAnchors:histogram(['specific_trim','engine_code','chassis_code','no_specific_trim_or_code']),
    editorial:histogram(['matched','specifications','seller_price','hidden']),
    normalizedPresence:histogram(['engineCc','powerHp','powerKw','fuel','powertrainKind']),
    enrichedPresence:histogram(['engineCc','powerHp','powerKw','fuel','powertrainKind']),
    proof:histogram(['bound_before_manual','bound_after_enrichment','invalid_after_enrichment','manual_provenance_rows']),
    proofFields:Object.fromEntries(PROOF_FIELDS.map(k=>[k,histogram(['bound','manual','manufacturer','official_registry','owner_reference','other'])])),
    matchMethods:histogram(METHODS),
    specifications:Object.fromEntries(SPEC_FIELDS.map(k=>[k,{states:histogram(STATES),reasons:histogram(REASONS)}])),
    specificationBlockerSets:{},specificationComplete:0,specificationIncomplete:0,
    positivePriceAndCompleteSpecifications:0,missingPriceAndCompleteSpecifications:0,
    completeAfterManualGuard:0,manualGuardInvalidatedProof:0,unprovenEnginePrecision:0,
    fieldValuesExported:false,offerIdentitiesExported:false,pricesRecalculated:false};
  const seen=new Map();await source.assertComplete();
  for await(const raw of source.rows()){
    auditNeed(clock()<deadlineAt,'deadline');m.rows++;
    auditNeed(m.rows<=pin.sourceRows,'row_count');
    const sourceId=String(raw?.inner_id??''),data=raw?.data;
    auditNeed(/^\d{1,32}$/.test(sourceId)&&data&&typeof data==='object'&&!Array.isArray(data),'source_shape');
    const id=auditHash('dubicars_uae_exact:'+sourceId).slice(0,24),rawHash=auditDigest(raw);
    const prior=seen.get(id),queue=dispositions.get(id),disposition=queue?.shift();
    auditNeed(disposition&&disposition.sourceOfferId===sourceId&&disposition.sourceSha256===rawHash,'disposition_binding');
    m.dispositionMatches++;
    if(prior){auditNeed(prior===rawHash&&disposition.decision==='identical_duplicate','duplicate');m.identicalDuplicateRows++;continue;}
    seen.set(id,rawHash);m.uniqueRows++;
    for(const field of RAW_FIELDS){const value=data[field];m.sourceFields[field][!present(value)?'missing':typeof value==='number'?'number':typeof value==='string'?'string':'other']++;}
    const price=data.price,amount=['number','string'].includes(typeof price)?Number(price):NaN;
    m.sourcePrice[!present(price)?'missing':!Number.isFinite(amount)?'nonfinite_or_other':amount>0?'positive':amount===0?'zero':'negative']++;
    m.currency[data.currency==='AED'?'aed':!present(data.currency)?'missing':'other']++;
    if(disposition.decision==='excluded'){
      m.excludedRows++;m.exclusions[Object.hasOwn(m.exclusions,disposition.reason)?disposition.reason:'other']++;continue;
    }
    auditNeed(disposition.decision==='admitted'&&SHA.test(disposition.detailSha256??'')&&SHA.test(disposition.projectionSha256??''),'admitted');
    const x=adapter.inspect(raw,{observedAt:source.sourceObservedAt,editorial,encyclopedia});
    auditNeed(x.normalized?.id===id&&x.enriched?.id===id&&Array.isArray(x.specifications)
      &&x.specifications.length===SPEC_FIELDS.length,'runtime_identity');m.admittedRows++;
    for(const [key,offer] of [['normalizedPresence',x.normalized],['enrichedPresence',x.enriched]])
      for(const field of Object.keys(m[key]))if(['fuel','powertrainKind'].includes(field)?present(offer[field])&&offer[field]!=='unknown':positive(offer[field]))m[key][field]++;
    const model=encyclopedia.models[x.modelKey];
    const annual=Array.isArray(model)?model.filter(v=>v.year===x.normalized.year):[];
    m.modelCoverage[!Array.isArray(model)||!model.length?'model_absent':!annual.length?'annual_absent':
      annual.some(v=>v.trims?.includes(x.trimToken))?'exact_trim_listed':'annual_present_no_exact_trim']++;
    const specific=/\d/u.test(x.trimToken)&&/[\p{L}]/u.test(x.trimToken);
    if(specific)m.identityAnchors.specific_trim++;if(present(x.normalized.engineCode))m.identityAnchors.engine_code++;
    if(present(x.normalized.chassisCode))m.identityAnchors.chassis_code++;
    if(!specific&&!present(x.normalized.engineCode)&&!present(x.normalized.chassisCode))m.identityAnchors.no_specific_trim_or_code++;
    if(x.editorialMatch){m.editorial.matched++;if(x.editorialMatch.specifications&&Object.keys(x.editorialMatch.specifications).length)m.editorial.specifications++;
      if(x.editorialMatch.sellerPrice)m.editorial.seller_price++;if(x.editorialMatch.status!=='visible')m.editorial.hidden++;}
    if(x.boundBefore)m.proof.bound_before_manual++;
    const proof=x.enriched.operational?.encyclopediaCalculation||x.enriched.encyclopediaCalculation;
    if(x.boundAfter){m.proof.bound_after_enrichment++;
      let manual=false;
      for(const field of PROOF_FIELDS)if(Object.hasOwn(proof.values||{},field)){
        m.proofFields[field].bound++;
        const kinds=new Set((proof.provenance?.[field]||[]).map(p=>p.kind));
        for(const kind of kinds){const k=['manual','manufacturer','official_registry','owner_reference'].includes(kind)?kind:'other';m.proofFields[field][k]++;if(k==='manual')manual=true;}
      }
      if(manual)m.proof.manual_provenance_rows++;
    }else if(proof)m.proof.invalid_after_enrichment++;
    m.matchMethods[!proof?'absent':METHODS.includes(proof.matchMethod)?proof.matchMethod:'other']++;
    const blockers=[];
    x.specifications.forEach((value,index)=>{
      const field=SPEC_FIELDS[index];auditNeed(STATES.includes(value.state),'specification_state');
      m.specifications[field].states[value.state]++;
      m.specifications[field].reasons[REASONS.includes(value.reason)?value.reason:'other_runtime_reason']++;
      if(!['exact','not_applicable'].includes(value.state))blockers.push(field+':'+value.state);
    });
    if(x.unprovenEnginePrecision){m.unprovenEnginePrecision++;blockers.push('engineCc:unproven_precision');}
    const blockerKey=blockers.length?blockers.join('|'):'none';m.specificationBlockerSets[blockerKey]=(m.specificationBlockerSets[blockerKey]??0)+1;
    auditNeed(x.complete===!blockers.length,'specification_gate');
    if(x.complete){m.specificationComplete++;m[positive(x.enriched.sourcePrice)?'positivePriceAndCompleteSpecifications':'missingPriceAndCompleteSpecifications']++;}
    else m.specificationIncomplete++;
    if(x.completeAfterManualGuard)m.completeAfterManualGuard++;
    if(x.boundAfter&&!x.boundAfterManualGuard)m.manualGuardInvalidatedProof++;
    if(m.rows%1024===0)await onProgress({phase:'uae_pricing_audit_counting',rows:m.rows});
  }
  await source.assertComplete();
  auditNeed(clock()<deadlineAt&&m.rows===pin.sourceRows&&m.admittedRows===pin.rows
    &&m.admittedRows+m.excludedRows+m.identicalDuplicateRows===m.rows
    &&[...dispositions.values()].every(rows=>rows.length===0),'reconciliation');
  auditNeed(reconciliation.sourceRows===m.rows&&reconciliation.admittedRows===m.admittedRows
    &&reconciliation.excludedRows===m.excludedRows&&reconciliation.identicalDuplicateRows===m.identicalDuplicateRows,'prepared_counts');
  m.preparedPriceCounts={pricedRows:reconciliation.pricedRows,sellerOnlyRows:reconciliation.sellerOnlyRows,unpricedRows:reconciliation.unpricedRows};
  m.comparison={completePositiveInputs:m.positivePriceAndCompleteSpecifications,preparedFullPrices:reconciliation.pricedRows,
    sameAggregateCount:m.positivePriceAndCompleteSpecifications===reconciliation.pricedRows,
    perOfferPriceComparisonPerformed:false,aggregateEqualityDoesNotProveSameOffers:true,
    needsSavedLedgerAudit:m.positivePriceAndCompleteSpecifications!==reconciliation.pricedRows||m.manualGuardInvalidatedProof>0};
  return m;
}
