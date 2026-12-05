import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';

const execute=promisify(execFile),SHA=/^[a-f0-9]{64}$/,ID=/^green-[1-9]\d*$/;
const need=(value,code)=>{if(!value)throw Error('green_prepared_audit_'+code);};
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value));
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const positive=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
const money=value=>positive(value)&&value<=Number.MAX_SAFE_INTEGER;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const names=['GENERATION.json','SOURCE.json','RUNTIME_CONTEXT.json','NORMALIZED.json','RECONCILIATION.json',
 'DISPOSITIONS.ndjson','details.sqlite','PRICING_CONTEXT.tar.gz'];
const contextNames=['GREEN_PRICING_CONTEXT.json','GREEN_RUNTIME_INPUTS.json','NORMALIZATION_CONTEXT.json','NORMALIZATION.ndjson',
 'evidence/baseline/current.json','data/catalog/green-corner/current.json',
 'data/catalog-editorial/current.json','data/offer-calculation-previews/current.json',
 'data/knowledge/management-vehicle-parameters/v1/current.json'];
const fuels=new Set(['petrol','diesel','lpg','cng','electric','hybrid']);
const reasonCodes=new Set(['editorial_hidden','source_inactive','saved_scenario','japan_preview','management_scenario','needs_data']);
const missingCodes=new Set(['validated_japan_preview_parameters','validated_management_parameters','complete_calculation_inputs',
 'certified_30_minute_power_kw','ice_power_kw','utilization_power_kw','power_hp','engine_cc','fuel','year','production_date',
 'source_currency_rate','official_source_currency_rate','official_eur_rate','fresh_official_usd_logistics_rate',
 'green_corner_cif_invoice_or_rate','fresh_official_currency_rates','vehicle_category','gross_vehicle_weight_kg','n1_ice_fuel',
 'transport_to_border_rub','personal_use_eligibility','customs_calculation_date','powertrain_kind']);
const normalizationReasons=new Set(['unknown_make','unknown_model','unknown_year','invalid_year','missing_photos','unknown_fuel',
 'baseline_identity_conflict','unknown_currency','unsupported_currency','unknown_source_price','invalid_source_price','source_price_unavailable']);
const preservedFields=new Set(['generation','trim','engineType','transmission','drive','bodyType','vehicleCategory','tnVedCode','n1IceFuel',
 'color','vin','frameNumber','auctionGrade','engineCc','grossVehicleWeightKg','powerHp','powerKw','icePowerKw','power30MinKw',
 'utilizationPowerKw','motorPeakKw','batteryKwh','mileageKm','personalUseEligible','japanPowerUnknown','power30MinKwByMotor','productionDate',
 'editorialSpecifications','encyclopediaCalculation','japanSupplierPower','astraPower30Evidence','modificationSelection','powerDataConfidence',
 'powerDataSource','fuel','powertrainKind','fuelPowertrainEvidence','unproven_fuel_powertrain','firstSeenAt','images']);
const increment=(counts,key)=>{counts[key]=(counts[key]??0)+1;};
const countCodes=(counts,values,allowed)=>{for(const value of new Set(values))increment(counts,allowed.has(value)?value:'other_code');};
const checkedJson=bytes=>{try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('green_prepared_audit_json');}};
function rows(bytes){const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return text.split('\n').filter(Boolean).map(value=>checkedJson(Buffer.from(value)));}
function identity(row){return object(row)&&ID.test(row.id??'')&&row.id==='green-'+row.sourceOfferId&&row.market==='japan'
 &&row.sourceId==='akebono_green_japan_open'&&row.offerType==='fixed';}
function indexed(input,code){need(Array.isArray(input),code);const result=new Map();for(const row of input){need(identity(row)&&!result.has(row.id),code);result.set(row.id,row);}return result;}
async function filePin(filename){
 const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
 const digest=createHash('sha256');let bytes=0;for await(const chunk of createReadStream(filename)){bytes+=chunk.length;digest.update(chunk);}
 const after=await fs.lstat(filename);need(before.ino===after.ino&&before.dev===after.dev&&before.mtimeMs===after.mtimeMs
  &&before.ctimeMs===after.ctimeMs&&before.size===bytes&&after.size===bytes,'file_changed');
 return {bytes,sha256:digest.digest('hex')};
}

/** Read only a fixed small subset from the already hash-verified context. No
 * tar path, link, device or filename chosen by an input can be extracted. */
async function extractContext(archive,directory){
 await fs.mkdir(directory,{mode:0o700});
 const code=`import sys,os,tarfile,json,pathlib
archive,out,wanted=sys.argv[1],sys.argv[2],set(json.loads(sys.argv[3]))
seen=set(); found=set(); count=0; total=0
with tarfile.open(archive,mode='r|gz') as stream:
 for member in stream:
  name=member.name
  while name.startswith('./'): name=name[2:]
  if name in ('','.'): 
   if not member.isdir(): raise ValueError('root')
   continue
  parts=pathlib.PurePosixPath(name).parts
  if name.startswith('/') or '\\\\' in name or '..' in parts or '.' in parts or not parts: raise ValueError('path')
  if not (member.isdir() or member.isfile()): raise ValueError('type')
  if member.isdir(): continue
  count+=1; total+=member.size
  if name in seen or count>10000 or member.size<0 or total>1024**3: raise ValueError('limits')
  seen.add(name)
  if name not in wanted: continue
  if member.size>64*1024**2: raise ValueError('selected_size')
  dest=os.path.join(out,*parts); os.makedirs(os.path.dirname(dest),mode=0o700,exist_ok=True)
  source=stream.extractfile(member)
  with open(dest,'xb') as target:
   os.chmod(dest,0o600); copied=0
   while True:
    chunk=source.read(1024**2)
    if not chunk: break
    copied+=len(chunk)
    if copied>member.size: raise ValueError('length')
    target.write(chunk)
   if copied!=member.size: raise ValueError('length')
  found.add(name)
if found!=wanted: raise ValueError('missing')
print(json.dumps({'files':len(found)}))`;
 try{
  const result=await execute('python3',['-c',code,archive,directory,JSON.stringify(contextNames)],
   {env:{PATH:'/usr/local/bin:/usr/bin:/bin'},timeout:120000,maxBuffer:4096});
  need(checkedJson(Buffer.from(result.stdout)).files===contextNames.length,'context_extract');
 }catch{throw Error('green_prepared_audit_context_extract');}
}

function coverage(input,pricingAsOf){
 const out={rows:input.length,knownYearRows:0,before1990Rows:0,knownCustomerFuelRows:0,unknownFuelRows:0,unrecognizedFuelRows:0,
  fuelDefaultBlockedRows:0,positiveEngineCcRows:0,positivePowerHpRows:0,positivePowerKwRows:0,positivePower30MinKwRows:0,
  positiveIcePowerKwRows:0,positiveUtilizationPowerKwRows:0,knownSourcePriceRows:0,missingPhotoRows:0,
  encyclopediaCalculationRows:0,editorialSpecificationsRows:0,managementKnowledgeRows:0,
  savedScenarioPreviewRows:0,managementScenarioPreviewRows:0,japanPreviewRows:0,fuelCategories:{},observedMissingFieldCombinations:{}};
 for(const row of input){
  const validYear=Number.isSafeInteger(row.year)&&row.year>0&&row.year<=new Date(pricingAsOf).getUTCFullYear()+1;
  if(validYear)out.knownYearRows++;if(validYear&&row.year<1990)out.before1990Rows++;
  const fuel=typeof row.fuel==='string'?row.fuel.trim():'';
  if(fuels.has(fuel))out.knownCustomerFuelRows++;else if(!fuel||/^(?:unknown|n\/?a|null|undefined|неизвестн[оыа]?|[-—])$/i.test(fuel))out.unknownFuelRows++;else out.unrecognizedFuelRows++;
  increment(out.fuelCategories,fuels.has(fuel)?fuel:!fuel?'absent':'other');
  if(row.operational?.fuelDefaultBlocked===true)out.fuelDefaultBlockedRows++;
  for(const [field,key] of [['engineCc','positiveEngineCcRows'],['powerHp','positivePowerHpRows'],['powerKw','positivePowerKwRows'],
   ['power30MinKw','positivePower30MinKwRows'],['icePowerKw','positiveIcePowerKwRows'],['utilizationPowerKw','positiveUtilizationPowerKwRows']])if(positive(row[field]))out[key]++;
  if(positive(row.sourcePrice))out.knownSourcePriceRows++;
  if(!Array.isArray(row.images)||row.images.length===0)out.missingPhotoRows++;
  for(const [field,key] of [['encyclopediaCalculation','encyclopediaCalculationRows'],['editorialSpecifications','editorialSpecificationsRows']])if(object(row[field]))out[key]++;
  if(object(row.operational?.managementKnowledge))out.managementKnowledgeRows++;
  if(money(row.savedCalculationPreview?.totalRub))out[row.savedCalculationPreview.managementLearned?'managementScenarioPreviewRows':'savedScenarioPreviewRows']++;
  if(money(row.japanDeliveredPreview?.totalRub))out.japanPreviewRows++;
  const missing=[!validYear?'year':null,!fuels.has(fuel)?'fuel':null,!positive(row.powerHp)?'powerHp':null,!positive(row.engineCc)?'engineCc':null].filter(Boolean);
  increment(out.observedMissingFieldCombinations,missing.join('+')||'none');
 }
 return out;
}

/** Aggregates only recorded values. Historical baseline prices are explicitly
 * not a replay of the old runtime and cannot establish a current price loss. */
export async function auditGreenPreparedGeneration({storage,reference,outputDirectory,onProgress=async()=>{}}={}){
 need(object(reference)&&/^gen_green_[1-9]\d*_[1-9]\d*$/.test(reference.generationId??'')
  &&SHA.test(reference.manifestSha256??'')&&SHA.test(reference.receiptSha256??'')&&SHA.test(reference.sourceReceiptSha256??'')
  &&reference.runtimeSha==='1d5bb7455c162a65bf06e1b20f392122badfad66','reference');
 need(storage&&typeof storage.getBinary==='function'&&typeof storage.assertPrivateBucket==='function'
  &&storage.putBinary===undefined&&storage.remove===undefined,'read_only_storage');
 const restored=await restorePrivateParserGeneration({market:'green',storage,owner:reference.owner,
  expectedReceiptSha256:reference.receiptSha256,outputDirectory,names,onProgress});
 need(restored.receipt.binding.generationId===reference.generationId&&restored.receipt.binding.runtimeSha===reference.runtimeSha
  &&restored.receipt.binding.generationManifestSha256===reference.manifestSha256,'private_binding');
 const read=async name=>fs.readFile(restored.paths[name]);
 const manifestBytes=await read('GENERATION.json'),manifest=checkedJson(manifestBytes);
 need(sha(manifestBytes)===reference.manifestSha256&&manifest.kind==='green-local-generation-v1'&&manifest.market==='green'
  &&manifest.generationId===reference.generationId&&manifest.pricingRuntimeSha===reference.runtimeSha
  &&manifest.sourceObservedAt===reference.sourceObservedAt&&manifest.pricingAsOf===reference.pricingAsOf
  &&manifest.source?.sourceRoot===reference.sourceRoot&&manifest.source.sourceCollectionSha===reference.sourceReceiptSha256
  &&natural(manifest.sourceRows)&&natural(manifest.rows),'manifest');
 const descriptors=new Map(Object.values(manifest.files??{}).map(file=>[file.name,file]));
 for(const name of names.filter(name=>!['GENERATION.json','PRICING_CONTEXT.tar.gz'].includes(name))){
  const expected=descriptors.get(name),actual=await filePin(restored.paths[name]);
  need(expected&&same(actual,{bytes:expected.bytes,sha256:expected.sha256}),'generation_file');
 }
 const source=checkedJson(await read('SOURCE.json')),context=checkedJson(await read('RUNTIME_CONTEXT.json'));
 need(same(source,manifest.source)&&sha(json(context.receipt))===manifest.contextReceiptSha256
  &&context.receiptSha256===manifest.contextReceiptSha256&&context.receipt?.runtimeSha===reference.runtimeSha,'context_binding');
 const normalized=checkedJson(await read('NORMALIZED.json')),snapshot=normalized.snapshot;
 need(normalized.sourceCollectionSha===reference.sourceReceiptSha256&&normalized.sourceSnapshotSha256===manifest.sourceSnapshotSha256
  &&sha(json(snapshot))===manifest.sourceSnapshotSha256&&context.receipt.sourceSnapshotSha256===manifest.sourceSnapshotSha256
  &&snapshot?.version===1&&snapshot.sourceCount===manifest.sourceRows&&snapshot.updatedAt===reference.sourceObservedAt,'normalized_binding');
 const sourceById=indexed(snapshot.items,'normalized_rows');need(sourceById.size===manifest.sourceRows,'normalized_count');
 const contextDirectory=path.join(outputDirectory,'audit-context');await extractContext(restored.paths['PRICING_CONTEXT.tar.gz'],contextDirectory);
 const archived=async name=>fs.readFile(path.join(contextDirectory,name));
 need(sha(await archived('GREEN_PRICING_CONTEXT.json'))===manifest.contextReceiptSha256
  &&sha(await archived('data/catalog/green-corner/current.json'))===manifest.sourceSnapshotSha256,'archived_context_binding');
 need(Array.isArray(context.receipt.files),'archived_data_pins');
 for(const name of contextNames.filter(name=>name.startsWith('data/'))){
  const pin=context.receipt.files.find(row=>row.file===name.slice(5)),bytes=await archived(name);
  need(pin&&pin.bytes===bytes.length&&pin.sha256===sha(bytes),'archived_data_pins');
 }
 const runtimeInputs=checkedJson(await archived('GREEN_RUNTIME_INPUTS.json')),
  normalizationContext=checkedJson(await archived('NORMALIZATION_CONTEXT.json')),
  baselineBytes=await archived('evidence/baseline/current.json'),baseline=checkedJson(baselineBytes);
 const baselineSha=sha(baselineBytes);
 need(runtimeInputs.kind==='green-runtime-inputs-v1'&&runtimeInputs.sourceSnapshotSha256===manifest.sourceSnapshotSha256
  &&runtimeInputs.baseline?.file==='evidence/baseline/current.json'&&runtimeInputs.baseline.sha256===baselineSha
  &&runtimeInputs.baseline.bytes===baselineBytes.length&&normalizationContext.kind==='green-normalization-context-v1'
  &&normalizationContext.sourceCollectionSha===reference.sourceReceiptSha256
  &&normalizationContext.normalizedSnapshotSha256===manifest.sourceSnapshotSha256
  &&normalizationContext.baseline?.sha256===baselineSha&&normalizationContext.completion?.normalizationComplete===true
  &&normalizationContext.completion.rows===manifest.sourceRows,'baseline_binding');
 const baselineObservation=runtimeInputs.objects?.find(row=>row.key==='catalog/green-corner/current.json');
 need(baselineObservation?.first?.sha256===baselineSha&&baselineObservation.rechecked?.sha256===baselineSha,'baseline_observation');
 need(baseline.version===1&&iso(baseline.updatedAt)&&natural(baseline.sourceCount)&&Array.isArray(baseline.items)&&baseline.items.length<=baseline.sourceCount,'baseline');
 const baselineById=indexed(baseline.items,'baseline_rows');
 const normalizationRows=rows(await archived('NORMALIZATION.ndjson')),normalizationById=new Map();
 const normalization={rows:0,baselineMatchedRows:0,identityConflictRows:0,reasons:{},preservedFields:{},rejectedFields:{},photoSources:{}};
 for(const row of normalizationRows){
  need(sourceById.has(row.id)&&!normalizationById.has(row.id)&&row.sourceOfferId===sourceById.get(row.id).sourceOfferId
   &&row.source?.collectionSha256===reference.sourceReceiptSha256
   &&Array.isArray(row.reasons)&&object(row.preservation)&&Array.isArray(row.preservation.fields)
   &&Array.isArray(row.preservation.rejectedFields)&&Array.isArray(row.preservation.identityConflicts),'normalization_ledger');
  normalizationById.set(row.id,row);normalization.rows++;
  if(row.preservation.baselineMatched)normalization.baselineMatchedRows++;if(row.preservation.identityConflicts.length)normalization.identityConflictRows++;
  countCodes(normalization.reasons,row.reasons,normalizationReasons);countCodes(normalization.preservedFields,row.preservation.fields,preservedFields);
  countCodes(normalization.rejectedFields,row.preservation.rejectedFields,preservedFields);
  increment(normalization.photoSources,['source','baseline','missing'].includes(row.preservation.photos)?row.preservation.photos:'other');
 }
 need(normalization.rows===manifest.sourceRows,'normalization_count');
 const dispositionRows=rows(await read('DISPOSITIONS.ndjson')),byId=new Map();
 for(const row of dispositionRows){need(sourceById.has(row.id)&&!byId.has(row.id)&&['priced','seller_only','unpriced'].includes(row.state)
  &&typeof row.admitted==='boolean'&&Array.isArray(row.missing)&&SHA.test(row.detailSha256??'')&&SHA.test(row.projectionSha256??''),'disposition');byId.set(row.id,row);}
 need(byId.size===sourceById.size,'disposition_count');
 const summary={sourceRows:manifest.sourceRows,admittedRows:0,excludedRows:0,pricedRows:0,sellerOnlyRows:0,unpricedRows:0,reasons:{},missing:{},missingCombinations:{}};
 const fullById=new Map(),pricesById=new Map(),selected={priced:[],seller_only:[],unpriced:[]};
 const db=new DatabaseSync(restored.paths['details.sqlite'],{readOnly:true,allowExtension:false});
 try{
  db.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
  need(db.prepare('PRAGMA quick_check').get().quick_check==='ok','details_integrity');
  for(const row of db.prepare('SELECT o.id,o.full_json,o.full_sha256,o.projection_json,o.projection_sha256,o.admitted,l.prices_gzip,l.sha256 city_sha256,c.json calculation_json,c.sha256 calculation_sha256 FROM offers o LEFT JOIN city_ledgers l ON l.id=o.id LEFT JOIN calculations c ON c.id=o.id').iterate()){
   const decision=byId.get(row.id),full=checkedJson(Buffer.from(row.full_json));
   need(decision&&identity(full)&&full.id===row.id&&!fullById.has(row.id)&&full.updatedAt===sourceById.get(row.id).updatedAt
    &&sha(row.full_json)===row.full_sha256&&row.full_sha256===decision.detailSha256
    &&sha(row.projection_json)===row.projection_sha256&&row.projection_sha256===decision.projectionSha256
    &&row.admitted===Number(decision.admitted)&&row.prices_gzip instanceof Uint8Array,'details_row');
   const priceBytes=gunzipSync(row.prices_gzip,{maxOutputLength:16*1024**2});need(sha(priceBytes)===row.city_sha256,'city_ledger');
   const prices=checkedJson(priceBytes);need(prices.baseRub===null||money(prices.baseRub),'base_price');
   need((prices.baseRub!==null)===(decision.state==='priced')&&(row.calculation_json!==null)===(prices.baseRub!==null),'price_state');
   if(row.calculation_json!==null){need(sha(row.calculation_json)===row.calculation_sha256,'calculation_hash');
    need(checkedJson(Buffer.from(row.calculation_json)).calculation?.totalRub===prices.baseRub,'calculation_total');}
   fullById.set(row.id,full);pricesById.set(row.id,prices);selected[decision.state].push(row.id);
   if(decision.admitted){summary.admittedRows++;summary[decision.state==='priced'?'pricedRows':decision.state==='seller_only'?'sellerOnlyRows':'unpricedRows']++;}else summary.excludedRows++;
   increment(summary.reasons,reasonCodes.has(decision.reason)?decision.reason:'other_code');
   countCodes(summary.missing,decision.missing,missingCodes);
   increment(summary.missingCombinations,[...new Set(decision.missing.map(code=>missingCodes.has(code)?code:'other_code'))].sort().join('+')||'none');
  }
 }finally{db.close();}
 need(fullById.size===sourceById.size,'details_count');
 const reconciliation=checkedJson(await read('RECONCILIATION.json'));
 need(same(reconciliation,manifest.reconciliation),'reconciliation_binding');
 for(const key of ['sourceRows','admittedRows','excludedRows','pricedRows','sellerOnlyRows','unpricedRows'])need(summary[key]===reconciliation[key],'reconciliation');
 const historical={semantics:'historical-recorded-values-no-runtime-replay',baselineRows:baselineById.size,
  baselineDeclaredSourceRows:baseline.sourceCount,overlapRows:0,exactMakeModelYearRows:0,
  oldReadyPositiveTotalRows:0,oldReadyPositiveTotalToNewBaseNullRows:0,
  oldSavedPreviewRows:0,oldJapanPreviewRows:0,oldDeliveredPreviewRows:0,oldAnyRecordedDeliveredPriceRows:0,
  oldAnyRecordedDeliveredPriceToNewBaseNullRows:0,oldAnyRecordedDeliveredPriceExactIdentityToNewBaseNullRows:0,
  oldKnownFuelToNormalizedUnknownRows:0,oldPositivePowerHpToNormalizedMissingRows:0,oldPositiveEngineCcToNormalizedMissingRows:0,
  oldSourcePriceChangedRows:0};
 for(const [id,old] of baselineById){
  const next=sourceById.get(id);if(!next)continue;historical.overlapRows++;
  const exact=['make','model','year'].every(key=>old[key]===next[key]),noPrice=pricesById.get(id).baseRub===null;
  if(exact)historical.exactMakeModelYearRows++;
  const ready=old.calculationStatus==='ready'&&old.catalogPricingMode!=='seller'&&money(old.totalRub);
  const saved=money(old.savedCalculationPreview?.totalRub),japan=money(old.japanDeliveredPreview?.totalRub),delivered=money(old.deliveredCalculationPreview?.totalRub);
  if(ready){historical.oldReadyPositiveTotalRows++;if(noPrice)historical.oldReadyPositiveTotalToNewBaseNullRows++;}
  if(saved)historical.oldSavedPreviewRows++;if(japan)historical.oldJapanPreviewRows++;if(delivered)historical.oldDeliveredPreviewRows++;
  if(ready||saved||japan||delivered){historical.oldAnyRecordedDeliveredPriceRows++;if(noPrice){historical.oldAnyRecordedDeliveredPriceToNewBaseNullRows++;if(exact)historical.oldAnyRecordedDeliveredPriceExactIdentityToNewBaseNullRows++;}}
  if(fuels.has(old.fuel)&&!fuels.has(next.fuel))historical.oldKnownFuelToNormalizedUnknownRows++;
  if(positive(old.powerHp)&&!positive(next.powerHp))historical.oldPositivePowerHpToNormalizedMissingRows++;
  if(positive(old.engineCc)&&!positive(next.engineCc))historical.oldPositiveEngineCcToNormalizedMissingRows++;
  if(old.sourcePrice!==next.sourcePrice||old.sourceCurrency!==next.sourceCurrency)historical.oldSourcePriceChangedRows++;
 }
 const byState=Object.fromEntries(Object.entries(selected).map(([state,ids])=>{
  const missing={},reasons={};for(const id of ids){const row=byId.get(id);countCodes(missing,row.missing,missingCodes);
   increment(reasons,reasonCodes.has(row.reason)?row.reason:'other_code');}
  return [state,{rows:ids.length,reasons,missing,
   normalizedBeforePricing:coverage(ids.map(id=>sourceById.get(id)),reference.pricingAsOf),prepared:coverage(ids.map(id=>fullById.get(id)),reference.pricingAsOf)}];
 }));
 const editorial=checkedJson(await archived('data/catalog-editorial/current.json')),
  previews=checkedJson(await archived('data/offer-calculation-previews/current.json')),
  management=checkedJson(await archived('data/knowledge/management-vehicle-parameters/v1/current.json'));
 need(object(editorial.entries)&&object(previews.entries)&&object(management.models),'manual_indexes');
 const manualInputs={savedPreviewIndexEntries:Object.keys(previews.entries).length,managementModelGroups:Object.keys(management.models).length,
  editorialEntries:Object.keys(editorial.entries).length};
 const contextCounts={};for(const key of ['brands','models','variants','compiledModels','compiledVariants','certifiedPowerReferences','powerKnowledge','sourceOffers','savedCalculations','managementModels','savedDonorScenarios'])
  if(natural(context.receipt.counts?.[key]))contextCounts[key]=context.receipt.counts[key];
 for(const name of names){const pin=restored.receipt.files.find(file=>file.name===name),actual=await filePin(restored.paths[name]);need(actual.bytes===pin.bytes&&actual.sha256===pin.sha256,'input_changed');}
 return {version:1,kind:'green-prepared-static-audit-v1',market:'green',generationId:reference.generationId,
  sourceObservedAt:reference.sourceObservedAt,pricingAsOf:reference.pricingAsOf,baselineUpdatedAt:baseline.updatedAt,
  manifestSha256:reference.manifestSha256,privateReceiptSha256:reference.receiptSha256,contextReceiptSha256:manifest.contextReceiptSha256,
  sourceSnapshotSha256:manifest.sourceSnapshotSha256,baselineSha256:baselineSha,summary,normalization,historical,byState,manualInputs,contextCounts,
  runtimeReplayed:false,sourceRawFetched:false,priceValuesReported:false,offerIdentifiersReported:false,publicationAuthority:false};
}
