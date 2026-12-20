import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {types} from 'node:util';
import {buildGeorgiaQueryIndex,buildGeorgiaRowKeys,createGeorgiaQuerySemantics} from './georgia-query-index.mjs';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price.ts';
import {catalogDisplayGroup,catalogDisplayPrice} from '../../apps/web/lib/catalog/display-order.ts';
import {catalogPowerBand} from '../../apps/web/lib/catalog/power-mix.ts';
import {isGeorgiaProviderPreservingSource,georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';

const SHA=/^[a-f0-9]{64}$/,GENERATION=/^gen_georgia_[1-9]\d*_[1-9]\d*$/,ID=/^[a-f0-9]{24}$/;
const SOURCES=['autopapa_georgia_open','myauto_georgia_list'];
const offerIdentity=row=>row?.market==='georgia'&&SOURCES.includes(row.sourceId)&&typeof row.sourceOfferId==='string'
  &&row.sourceOfferId.length>0&&ID.test(row.id??'')&&hash(row.sourceId+':'+row.sourceOfferId).slice(0,24)===row.id;
const hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const need=(value,reason)=>{if(!value)throw Error('georgia_generation_'+reason);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const FILES={details:'details.sqlite',query:'query.sqlite',semantics:'FILTER_SEMANTICS.json',fx:'FX_RECEIPT.json',
  context:'RUNTIME_CONTEXT.json',source:'SOURCE.json',normalized:'NORMALIZED.json',reconciliation:'RECONCILIATION.json',
  dispositions:'DISPOSITIONS.ndjson',manifest:'GENERATION.json'};
const preparedGenerationProofs=new WeakMap();

/** Local completion authority is issued only by this actual builder. It is
 * distinct from a privately stored generation reference and never survives a
 * JSON roundtrip. Consumers still verify every sealed local file before use. */
export function georgiaPreparedGenerationProof(value){
  const proof=preparedGenerationProofs.get(value);
  need(proof&&digest(value)===proof.resultSha256,'prepared_result_authority');
  return structuredClone(proof);
}
function freezePlainSnapshot(snapshot){
  const visited=new WeakSet(),active=new WeakSet(),nodes=[];
  const inspect=value=>{
    if(value===null||value===undefined||typeof value==='string'||typeof value==='boolean')return;
    if(typeof value==='number'){need(Number.isFinite(value),'snapshot_data');return;}
    need(typeof value==='object'&&!types.isProxy(value),'snapshot_data');
    const prototype=Object.getPrototypeOf(value);
    need((Array.isArray(value)?prototype===Array.prototype:prototype===Object.prototype||prototype===null)
      &&Object.getOwnPropertySymbols(value).length===0&&!active.has(value),'snapshot_data');
    if(visited.has(value))return;
    active.add(value);
    for(const descriptor of Object.values(Object.getOwnPropertyDescriptors(value))){
      need(Object.hasOwn(descriptor,'value'),'snapshot_data');inspect(descriptor.value);
    }
    active.delete(value);visited.add(value);nodes.push(value);
  };
  // Validate the entire graph before freezing anything or invoking JSON.
  // Accessors, executable JSON hooks, proxies and cycles cannot manufacture
  // changing data behind an apparently frozen outer object.
  inspect(snapshot);for(const value of nodes)Object.freeze(value);
}
async function sealFile(filename){
  const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
  const sum=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(filename)){sum.update(chunk);bytes+=chunk.length;}
  const after=await fs.lstat(filename);
  need(before.ino===after.ino&&before.dev===after.dev&&before.mtimeMs===after.mtimeMs&&before.ctimeMs===after.ctimeMs&&bytes===after.size,'file_changed');
  return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}
async function jsonFile(filename,value){await fs.writeFile(filename,JSON.stringify(value),{flag:'wx',mode:0o600});return sealFile(filename);}
function publicProjection(offer){
  const {operational:_operational,vin:_vin,frameNumber:_frame,...row}=offer;
  const images=Array.isArray(row.images)?row.images.slice(0,1):[];
  return {...row,images,cardImageUrl:row.cardImageUrl||images[0]?.url||''};
}
function orderKeys(row){
  const group=catalogDisplayGroup(row),freshness=Date.parse(String(row.auctionDate||row.sourcePublishedAt||row.firstSeenAt||row.updatedAt||''))||0;
  return [Number(calculatedCatalogPrice(row)>0),group,group===2?catalogDisplayPrice(row):0,
    group===2?0:Number(catalogPowerBand(row)==='low'),freshness,String(row.updatedAt||'')];
}
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;

/** The saved-source verifier supplies this scope. Raw navigation proof remains
 * provider-specific; the builder binds its complete bytes and reconciles every
 * canonical ID. Complete traversal of one provider never means complete Georgia. */
export function georgiaSourceDescriptor(source){
  if(isGeorgiaProviderPreservingSource(source))return georgiaProviderPreservingDescriptor(source);
  const identity=source?.identity??source?.sourceIdentity,collection=source?.collection;
  need(identity&&/^[1-9]\d*$/.test(identity.runId??'')&&/^[1-9]\d*$/.test(identity.attempt??'')
    &&/^[a-f0-9]{40}$/.test(identity.revision??''),'source_identity');
  const sourceRoot='catalog/market-rebuild/v1/georgia/runs/'+identity.runId+'/'+identity.attempt+'/source/';
  need(source.sourceRoot===sourceRoot&&collection&&['collection.json',sourceRoot+'collection.json'].includes(collection.key)
    &&Number.isSafeInteger(collection.bytes)&&collection.bytes>0&&SHA.test(collection.sha256??'')
    &&(source.sourceCollectionSha===undefined||source.sourceCollectionSha===collection.sha256),'source_collection');
  need(iso(source.sourceObservedAt)&&iso(source.sourceFinishedAt)&&source.sourceFinishedAt>=source.sourceObservedAt
    &&natural(source.sourceCount)&&source.captureComplete===true&&same(source.requiredSourceIds,SOURCES)
    &&Array.isArray(source.providers)&&source.providers.length===SOURCES.length,'source_scope');
  let unique=0,rawRows=0,captured=0,totalPageCount=0;
  for(const [index,provider] of source.providers.entries()){
    need(provider?.sourceId===SOURCES[index],'provider_identity');
    if(provider.status==='not_collected'){
      need(provider.sourceCount===null&&provider.rawRows===null&&provider.pageCount===null&&provider.paginationProof===null,'provider_absence');
      continue;
    }
    const proof=provider.paginationProof;
    need(provider.status==='captured_complete'&&natural(provider.sourceCount)&&natural(provider.rawRows)
      &&Number.isSafeInteger(provider.pageCount)&&provider.pageCount>0&&object(proof)&&proof.version===1
      &&typeof proof.kind==='string'&&SHA.test(proof.scopeSha256??'')&&proof.pageCount===provider.pageCount
      &&proof.rawRows===provider.rawRows&&proof.uniqueSourceIds===provider.sourceCount
      &&natural(proof.duplicateRows)&&proof.rawRows===proof.uniqueSourceIds+proof.duplicateRows
      &&proof.allCanonicalRowsAccountedFor===true&&proof.upstreamAtomicSnapshot===false,'provider_proof');
    captured++;unique+=provider.sourceCount;rawRows+=provider.rawRows;totalPageCount+=provider.pageCount;
  }
  const pagination=source.paginationProof;
  need(captured>0&&unique===source.sourceCount&&source.marketCoverageComplete===(captured===SOURCES.length)
    &&pagination?.version===1&&pagination.kind==='georgia-provider-pagination-proof-v1'&&SHA.test(pagination.scopeSha256??'')
    &&pagination.rawRows===rawRows&&pagination.uniqueSourceIds===unique&&same(pagination.providers,source.providers),'provider_reconciliation');
  if(source.sourceStartedAt!==undefined)need(iso(source.sourceStartedAt)&&source.sourceStartedAt<=source.sourceObservedAt,'source_chronology');
  need(source.totalPageCount===undefined||source.totalPageCount===totalPageCount,'source_page_count');
  const references=source.providerReferences;
  if(source.marketCoverageComplete||references!==undefined){
    need(source.marketCoverageComplete&&Array.isArray(references)&&references.length===SOURCES.length,'provider_references');
    const roots=new Set([sourceRoot]);
    for(const [index,reference] of references.entries()){
      const owner=reference?.identity,provider=source.providers[index];
      need(reference?.sourceId===SOURCES[index]&&owner&&/^[1-9]\d*$/.test(owner.runId??'')&&/^[1-9]\d*$/.test(owner.attempt??'')
        &&/^[a-f0-9]{40}$/.test(owner.revision??'')&&SHA.test(reference.collectionSha256??''),'provider_reference');
      const base='catalog/market-rebuild/v1/georgia/runs/'+owner.runId+'/'+owner.attempt+'/source/';
      need([base,base+'providers/'+reference.sourceId+'/'].includes(reference.sourceRoot)&&!roots.has(reference.sourceRoot)
        &&same(reference,provider.providerReference),'provider_reference_binding');roots.add(reference.sourceRoot);
      need(iso(provider.sourceStartedAt)&&iso(provider.sourceObservedAt)&&iso(provider.sourceFinishedAt)
        &&provider.sourceStartedAt<=provider.sourceObservedAt&&provider.sourceObservedAt<=provider.sourceFinishedAt,'provider_chronology');
    }
    need(source.sourceStartedAt===source.providers.map(row=>row.sourceStartedAt).sort()[0]
      &&source.sourceObservedAt===source.providers.map(row=>row.sourceObservedAt).sort().at(-1)
      &&source.sourceFinishedAt===source.providers.map(row=>row.sourceFinishedAt).sort().at(-1),'source_chronology');
  }
  return {version:1,kind:'georgia-generation-source-v1',market:'georgia',sourceRoot,
    sourceIdentity:structuredClone(identity),collection:structuredClone(collection),sourceCollectionSha:collection.sha256,
    ...(source.sourceStartedAt===undefined?{}:{sourceStartedAt:source.sourceStartedAt}),
    sourceObservedAt:source.sourceObservedAt,sourceFinishedAt:source.sourceFinishedAt,sourceCount:source.sourceCount,totalPageCount,
    captureComplete:true,marketCoverageComplete:source.marketCoverageComplete,requiredSourceIds:[...SOURCES],
    ...(references===undefined?{}:{providerReferences:structuredClone(references)}),
    providers:structuredClone(source.providers),paginationProof:structuredClone(pagination),
    publicationAuthority:false,withdrawalAuthority:false};
}

/** Materialize only verified preparation outputs. There are no rate, source,
 * encyclopedia or network clients here. Every normalized source ID is checked
 * against the sealed snapshot, including hidden and unpriced source rows. */
export async function buildGeorgiaGeneration({context,normalizedSnapshot,source,semanticModels,generationId,outputDirectory,
  preparedBatch,preparedBatches,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const receipt=context?.receipt;
  need(receipt?.version===1&&receipt.kind==='georgia-pricing-context-v1'&&receipt.market==='georgia'&&receipt.pricingMarket==='georgia'
    &&SHA.test(context.receiptSha256??'')&&digest(receipt)===context.receiptSha256,'context');
  need(!Object.hasOwn(receipt,'georgiaBundledKnowledgeReceiptSha256')||SHA.test(receipt.georgiaBundledKnowledgeReceiptSha256??''),'bundled_knowledge_binding');
  freezePlainSnapshot(normalizedSnapshot);
  need(normalizedSnapshot?.version===1&&Array.isArray(normalizedSnapshot.items)
    &&normalizedSnapshot.sourceCount===normalizedSnapshot.items.length&&normalizedSnapshot.updatedAt===receipt.sourceObservedAt
    &&digest(normalizedSnapshot)===receipt.sourceSnapshotSha256
    &&receipt.counts.sourceOffers===normalizedSnapshot.items.length,'normalized_source');
  const sourceDescriptor=georgiaSourceDescriptor(source);
  need(GENERATION.test(generationId??'')&&path.isAbsolute(outputDirectory),'scope');
  need(sourceDescriptor.sourceCount===normalizedSnapshot.sourceCount
    &&sourceDescriptor.sourceObservedAt===receipt.sourceObservedAt
    &&receipt.sourceBinding.sourceDescriptorSha256===digest(sourceDescriptor),'source_authority');
  need(Array.isArray(semanticModels)&&receipt.semanticModelsSha256===digest(semanticModels),'semantic_models');
  need(Boolean(preparedBatch)!==Boolean(preparedBatches),'batches');
  const fx=receipt.fxBatch,sourceCollectionSha=receipt.sourceBinding?.sourceCollectionSha;
  need(SHA.test(sourceCollectionSha??'')&&sourceCollectionSha===sourceDescriptor.sourceCollectionSha
    &&fx?.receipt?.market==='georgia'&&digest(fx.receipt)===fx.receiptSha256,'input_binding');
  const contextSha=context.receiptSha256,normalizedSha=receipt.sourceSnapshotSha256;
  const sourceSeal=digest(sourceDescriptor),modelsSeal=digest(semanticModels);
  // The full source graph is immutable after its initial hash. Only the small
  // contextual seals need rechecking at each batch/query authority boundary;
  // the full source hash is checked again before the final generation seal.
  const check=async()=>{await assertAuthority();need(digest(receipt)===contextSha
    &&digest(georgiaSourceDescriptor(source))===sourceSeal&&digest(semanticModels)===modelsSeal,'inputs_changed');};
  await check();await fs.mkdir(outputDirectory,{mode:0o700});need(await fs.realpath(outputDirectory)===outputDirectory,'directory');
  const paths=Object.fromEntries(Object.entries(FILES).map(([key,name])=>[key,path.join(outputDirectory,name)]));
  const db=new DatabaseSync(paths.details,{allowExtension:false});let closed=false,done=false;
  const ledger=await fs.open(paths.dispositions,'wx',0o600);let ledgerClosed=false;
  const counts={sourceRows:normalizedSnapshot.items.length,processedRows:0,admittedRows:0,excludedRows:0,
    sourceRawRows:isGeorgiaProviderPreservingSource(sourceDescriptor)?sourceDescriptor.providers[0].rawRows:sourceDescriptor.paginationProof.rawRows,
    ...(isGeorgiaProviderPreservingSource(sourceDescriptor)?{retainedInputRows:sourceDescriptor.retainedBaseline.rowCount}:{}),pricedRows:0,sellerOnlyRows:0,unpricedRows:0,
    unknownYearRows:0,before2015Rows:0,missingPhotoRows:0,missingMakeModelRows:0,exclusions:{}};
  let deliveryCities,deliveryTariffVersion,deliveryQuoteStatuses;const modelPairs=new Map();
  try{
    db.exec(`PRAGMA trusted_schema=OFF;PRAGMA journal_mode=DELETE;PRAGMA temp_store=FILE;
      CREATE TABLE expected(id TEXT PRIMARY KEY,source_offer_id TEXT NOT NULL,input_ordinal INTEGER NOT NULL,seen INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT NOT NULL,full_sha256 TEXT NOT NULL,projection_json TEXT NOT NULL,
        projection_sha256 TEXT NOT NULL,admitted INTEGER NOT NULL,year REAL,canonical_ordinal INTEGER UNIQUE);
      CREATE TABLE calculations(id TEXT PRIMARY KEY,json TEXT NOT NULL,sha256 TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE ordering(id TEXT PRIMARY KEY,calculated INTEGER,display_group INTEGER,expensive_price REAL,low_power INTEGER,freshness REAL,updated_at TEXT,input_ordinal INTEGER);
      CREATE TABLE city_ledgers(id TEXT PRIMARY KEY,prices_gzip BLOB NOT NULL,sha256 TEXT NOT NULL) WITHOUT ROWID;
      BEGIN;`);
    const expect=db.prepare('INSERT INTO expected(id,source_offer_id,input_ordinal) VALUES(?,?,?)');
    const providerCounts=Object.fromEntries(SOURCES.map(sourceId=>[sourceId,0]));
    for(const [inputOrdinal,offer] of normalizedSnapshot.items.entries()){
      need(offerIdentity(offer),'source_identity');expect.run(offer.id,offer.sourceOfferId,inputOrdinal);providerCounts[offer.sourceId]++;
    }
    for(const provider of sourceDescriptor.providers)
      need(providerCounts[provider.sourceId]===(provider.sourceCount??0),'source_provider_counts');
    const found=db.prepare('SELECT * FROM expected WHERE id=?'),seen=db.prepare('UPDATE expected SET seen=1 WHERE id=?');
    const put=db.prepare('INSERT INTO offers VALUES(?,?,?,?,?,?,?,NULL)'),putCalculation=db.prepare('INSERT INTO calculations VALUES(?,?,?)');
    const putCities=db.prepare('INSERT INTO city_ledgers VALUES(?,?,?)');
    const putOrder=db.prepare('INSERT INTO ordering VALUES(?,?,?,?,?,?,?,?)');
    for await(const batch of preparedBatch?[preparedBatch]:preparedBatches){
      await check();
      need(batch?.completed===true&&batch.kind==='georgia-pricing-batch-v1'&&batch.market==='georgia'&&batch.pricingMarket==='georgia'
        &&batch.contextReceiptSha256===contextSha&&batch.sourceCollectionSha===sourceCollectionSha
        &&batch.runtimeSha===receipt.runtimeSha&&batch.sourceObservedAt===receipt.sourceObservedAt&&batch.pricingAsOf===receipt.pricingAsOf
        &&batch.networkAttempts===0&&batch.storageWrites===0&&batch.unsealedReads===0
        &&Array.isArray(batch.offers)&&Array.isArray(batch.dispositions)&&batch.offers.length===batch.dispositions.length,'pricing_batch');
      if(!deliveryCities){deliveryCities=structuredClone(batch.deliveryCities);deliveryTariffVersion=batch.deliveryTariffVersion;
        deliveryQuoteStatuses=structuredClone(batch.deliveryQuoteStatuses);}
      need(same(deliveryCities,batch.deliveryCities)&&deliveryTariffVersion===batch.deliveryTariffVersion
        &&same(deliveryQuoteStatuses,batch.deliveryQuoteStatuses)
        &&Array.isArray(deliveryCities)&&deliveryCities.length>0&&new Set(deliveryCities).size===deliveryCities.length,'delivery_binding');
      const cityKeys=[...deliveryCities,'__unquoted__'];
      for(let index=0;index<batch.offers.length;index++){
        const full=structuredClone(batch.offers[index]),disposition=batch.dispositions[index],expected=found.get(full.id);
        need(expected&&expected.seen===0&&expected.source_offer_id===full.sourceOfferId
          &&offerIdentity(full)&&full.offerType==='fixed'
          &&disposition?.id===full.id&&disposition.sourceOfferId===full.sourceOfferId
          &&typeof disposition.admitted==='boolean'&&['priced','seller_only','unpriced'].includes(disposition.state)
          &&typeof disposition.reason==='string'&&Array.isArray(disposition.missing),'prepared_identity');
        need(!disposition.admitted||(Number.isInteger(full.year)&&full.year>=2015&&full.year<=Number(receipt.pricingAsOf.slice(0,4))+1),'minimum_year');
        const projection=publicProjection(full),prices=batch.cityPrices?.[full.id],calculation=batch.calculations?.[full.id];
        const rub=calculatedCatalogPrice(projection)||null;
        need(object(prices)&&prices.baseRub===rub&&same(Object.keys(prices.values),cityKeys)
          &&same(Object.keys(prices.quoteStatuses),cityKeys)&&object(prices.patches),'city_coverage');
        need((rub===null)===(disposition.state!=='priced')&&(rub===null)===(calculation===undefined),'price_state');
        for(const key of cityKeys){
          const value=prices.values[key];
          need(value===null||typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=Number.MAX_SAFE_INTEGER,'city_price');
          need(rub===null?value===null:object(prices.patches[key])&&value>0,'city_calculation');
        }
        if(calculation){
          need(calculation.calculation?.totalRub===rub&&Array.isArray(calculation.calculation.breakdown)
            &&calculation.calculation.breakdown.reduce((sum,line)=>sum+line.amountRub,0)===rub,'calculation_ledger');
          const json=JSON.stringify(calculation);putCalculation.run(full.id,json,hash(json));
        }
        const fullJson=JSON.stringify(full),projectionJson=JSON.stringify(projection),cityJson=JSON.stringify(prices),packed=gzipSync(cityJson,{level:1});
        need(gunzipSync(packed).toString('utf8')===cityJson,'city_readback');
        put.run(full.id,fullJson,hash(fullJson),projectionJson,hash(projectionJson),Number(disposition.admitted),
          typeof full.year==='number'&&Number.isFinite(full.year)?full.year:null);
        putCities.run(full.id,packed,hash(cityJson));seen.run(full.id);counts.processedRows++;
        if(!Number.isSafeInteger(full.year)||full.year<=0||full.year>Number(receipt.pricingAsOf.slice(0,4))+1)counts.unknownYearRows++;
        else if(full.year<2015)counts.before2015Rows++;
        if(disposition.admitted){
          counts.admittedRows++;putOrder.run(full.id,...orderKeys(projection),expected.input_ordinal);counts[disposition.state==='priced'?'pricedRows':disposition.state==='seller_only'?'sellerOnlyRows':'unpricedRows']++;
          if(!projection.cardImageUrl)counts.missingPhotoRows++;
          if(!full.make||!full.model)counts.missingMakeModelRows++;
          modelPairs.set(JSON.stringify([full.make,full.model]),{make:full.make,model:full.model});
        }else{counts.excludedRows++;counts.exclusions[disposition.reason]=(counts.exclusions[disposition.reason]||0)+1;}
        await ledger.writeFile(JSON.stringify({...disposition,decision:disposition.admitted?'admitted':'excluded',detailSha256:hash(fullJson),projectionSha256:hash(projectionJson)})+'\n');
      }
      db.exec('COMMIT;BEGIN;');await onProgress({phase:'georgia_preparing',...counts});
    }
    db.exec('COMMIT;');
    need(counts.processedRows===counts.sourceRows&&counts.admittedRows+counts.excludedRows===counts.sourceRows
      &&db.prepare('SELECT COUNT(*) n FROM expected WHERE seen=0').get().n===0,'reconciliation');
    need(deliveryCities&&deliveryTariffVersion,'delivery_binding');await check();await ledger.sync();await ledger.close();ledgerClosed=true;
    const semantics=createGeorgiaQuerySemantics({models:semanticModels,modelPairs:[...modelPairs.values()],pricingAsOf:receipt.pricingAsOf,deliveryCities,deliveryTariffVersion,deliveryQuoteStatuses});
    const binding={version:1,market:'georgia',minimumYear:2015,generationId,sourceCollectionSha,contextReceiptSha256:contextSha,
      pricingReceiptSha256:fx.receiptSha256,filterSemanticsSha256:semantics.receiptSha256,pricingRuntimeSha:receipt.runtimeSha,
      sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf};
    const getCity=db.prepare('SELECT * FROM city_ledgers WHERE id=?'),setOrdinal=db.prepare('UPDATE offers SET canonical_ordinal=? WHERE id=?');
    const queryRows=async function*(){let ordinal=0;
      for(const saved of db.prepare('SELECT offers.* FROM offers JOIN ordering ON ordering.id=offers.id WHERE admitted=1 ORDER BY calculated DESC,display_group ASC,expensive_price ASC,low_power DESC,freshness DESC,updated_at DESC,input_ordinal').iterate()){
        need(hash(saved.full_json)===saved.full_sha256&&hash(saved.projection_json)===saved.projection_sha256,'stored_offer');
        const full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json),city=getCity.get(full.id);
        const json=gunzipSync(city.prices_gzip).toString('utf8');need(hash(json)===city.sha256,'stored_cities');
        const prices=JSON.parse(json),base=prices.baseRub,baseLedger=base?digest(['georgia-calculation-v1',full.id,base,contextSha]):null;
        setOrdinal.run(ordinal,full.id);
        yield {projection,keys:buildGeorgiaRowKeys(full),canonicalOrdinal:ordinal++,
          detailLocator:{version:1,file:'details.sqlite',id:full.id,sha256:saved.full_sha256},
          frozenPrice:{totalRub:base,ledgerSha256:baseLedger},
          cityPrices:Object.fromEntries(semantics.cityKeys.map(key=>[key,{totalRub:prices.values[key],
            ledgerSha256:base?digest(['georgia-city-calculation-v1',baseLedger,key,prices.patches[key]]):null}]))};
      }
    };
    db.exec('BEGIN;');const queryIndex=await buildGeorgiaQueryIndex({filename:paths.query,binding,rows:queryRows(),
      expectedRows:counts.admittedRows,cityKeys:semantics.cityKeys,assertAuthority:check});db.exec('COMMIT;');
    db.exec('DROP TABLE expected;DROP TABLE ordering;VACUUM;');need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','details_integrity');
    db.close();closed=true;
    const reconciliation={version:1,kind:'georgia-generation-reconciliation-v1',market:'georgia',generationId,minimumYear:2015,
      ...counts,cityCount:semantics.cityKeys.length,cityPriceRows:counts.admittedRows*semantics.cityKeys.length,
      sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf,allInputRowsAccountedFor:true,
      captureComplete:sourceDescriptor.captureComplete,marketCoverageComplete:sourceDescriptor.marketCoverageComplete,
      ...(isGeorgiaProviderPreservingSource(sourceDescriptor)?{assemblyComplete:true}:{}),
      sourceApiCalls:0,otherMarketsWritten:false,missingValuesInvented:false,published:false};
    const files={details:await sealFile(paths.details),query:queryIndex.file,
      semantics:await jsonFile(paths.semantics,semantics.receipt),fx:await jsonFile(paths.fx,fx),
      context:await jsonFile(paths.context,context),source:await jsonFile(paths.source,sourceDescriptor),
      normalized:await jsonFile(paths.normalized,{version:1,kind:'georgia-normalized-source-v1',market:'georgia',sourceCollectionSha,
        sourceSnapshotSha256:normalizedSha,snapshot:normalizedSnapshot}),
      reconciliation:await jsonFile(paths.reconciliation,reconciliation),dispositions:await sealFile(paths.dispositions)};
    const manifest={version:1,schemaVersion:1,kind:'georgia-local-generation-v1',market:'georgia',vehicleMarket:'georgia',minimumYear:2015,
      generationId,source:sourceDescriptor,sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf,pricingRuntimeSha:receipt.runtimeSha,
      contextReceiptSha256:contextSha,pricingReceiptSha256:fx.receiptSha256,sourceSnapshotSha256:normalizedSha,
      ...(receipt.georgiaBundledKnowledgeReceiptSha256===undefined?{}:{georgiaBundledKnowledgeReceiptSha256:receipt.georgiaBundledKnowledgeReceiptSha256}),
      filterSemanticsSha256:semantics.receiptSha256,queryIndex,files,rows:counts.admittedRows,sourceRows:counts.sourceRows,
      cityKeys:semantics.cityKeys,cityLedgerCodec:'gzip-georgia-city-prices-v1',canonicalOrder:'runtime-display-source-balance-v1',reconciliation,
      prepared:true,published:false,activationAuthorized:false};
    await check();need(digest(normalizedSnapshot)===normalizedSha,'inputs_changed');
    for(const file of Object.values(files))await fs.chmod(path.join(outputDirectory,file.name),0o400);
    const descriptor=await jsonFile(paths.manifest,manifest);await fs.chmod(paths.manifest,0o400);done=true;
    await onProgress({phase:'georgia_generation_prepared',generationId,rows:counts.admittedRows,manifestSha256:descriptor.sha256});
    const result={manifest,manifestSha256:descriptor.sha256,manifestPath:paths.manifest,paths,files,queryIndex,reconciliation};
    admissionInputs.set(result,{context,normalizedSnapshot,source,semanticModels,deliveryCities,deliveryTariffVersion,deliveryQuoteStatuses});
    preparedGenerationProofs.set(result,{version:1,generationId,manifestSha256:descriptor.sha256,
      directory:outputDirectory,contextReceiptSha256:contextSha,sourceDescriptorSha256:files.source.sha256,
      resultSha256:digest(result)});
    return result;
  }finally{if(!closed)db.close();if(!ledgerClosed)await ledger.close();if(!done)await fs.rm(paths.manifest,{force:true});}
}

// Rebuild only the private admission index, without repeating pricing, FX or
// supplier calls. A hidden offer remains in the source and disposition ledger.
const admissionInputs=new WeakMap();
export async function excludeGeorgiaGalleryFailures(parent,missing,outputDirectory,assertAuthority){
 const proof=georgiaPreparedGenerationProof(parent),bound=admissionInputs.get(parent);
 need(bound&&missing instanceof Set&&missing.size>0,'gallery_filter');
 const pending=new Set(missing);
 const verify=async()=>{
  await assertAuthority();georgiaPreparedGenerationProof(parent);
  for(const key of ['details','dispositions']){
   need(same(await sealFile(parent.paths[key]),parent.files[key]),'gallery_parent_changed');
  }
 };
 await verify();
 const {context,normalizedSnapshot,source,semanticModels,deliveryCities,deliveryTariffVersion,deliveryQuoteStatuses}=bound;
 const {runtimeSha,sourceObservedAt,pricingAsOf}=context.receipt;
 let hidden=0;
 async function* batches(){
  const db=new DatabaseSync(parent.paths.details,{readOnly:true,allowExtension:false});
  try{
   const lookup=db.prepare('SELECT o.*,c.json AS calculation,c.sha256 AS calc_hash,p.prices_gzip,p.sha256 AS price_hash FROM offers o JOIN city_ledgers p ON p.id=o.id LEFT JOIN calculations c ON c.id=o.id WHERE o.id=?');
   const fresh=()=>({kind:'georgia-pricing-batch-v1',completed:true,market:'georgia',pricingMarket:'georgia',
    networkAttempts:0,storageWrites:0,unsealedReads:0,contextReceiptSha256:proof.contextReceiptSha256,
    sourceCollectionSha:parent.manifest.source.sourceCollectionSha,runtimeSha,sourceObservedAt,pricingAsOf,
    deliveryCities,deliveryTariffVersion,deliveryQuoteStatuses,offers:[],dispositions:[],cityPrices:{},calculations:{}});
   let batch=fresh();
   const file=await fs.open(parent.paths.dispositions,'r');
   try{for await(const line of file.readLines()){
    const {decision,detailSha256,projectionSha256,...row}=JSON.parse(line);
    const saved=lookup.get(row.id);
    need(saved&&hash(saved.full_json)===detailSha256&&saved.full_sha256===detailSha256
     &&hash(saved.projection_json)===projectionSha256&&saved.projection_sha256===projectionSha256
     &&saved.admitted===Number(row.admitted)&&decision===(row.admitted?'admitted':'excluded'),'gallery_original');
    const offer=JSON.parse(saved.full_json),prices=gunzipSync(saved.prices_gzip);
    need(hash(prices)===saved.price_hash,'gallery_city');
    batch.cityPrices[row.id]=JSON.parse(prices);
    if(saved.calculation!==null){
     need(hash(saved.calculation)===saved.calc_hash,'gallery_price');
     batch.calculations[row.id]=JSON.parse(saved.calculation);
    }
    if(pending.delete(row.id)){
     need(offer.sourceId==='autopapa_georgia_open','gallery_provider');
     if(row.admitted){row.admitted=false;row.reason='awaiting_verified_gallery';hidden++;}
    }
    batch.offers.push(offer);batch.dispositions.push(row);
    if(batch.offers.length===100){yield batch;batch=fresh();}
   }}finally{await file.close();}
   if(batch.offers.length)yield batch;
  }finally{db.close();}
 }
 const result=await buildGeorgiaGeneration({context,normalizedSnapshot,source,semanticModels,generationId:proof.generationId,
  outputDirectory,preparedBatches:batches(),assertAuthority});
 await verify();
 need(pending.size===0&&result.manifest.rows===parent.manifest.rows-hidden
  &&result.manifest.sourceRows===parent.manifest.sourceRows&&result.manifest.sourceSnapshotSha256===parent.manifest.sourceSnapshotSha256,
  'gallery_reconciliation');
 need(!hidden||result.manifest.rows>0,'gallery_all_hidden');
 return result;
}
