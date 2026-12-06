import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {buildGreenQueryIndex,buildGreenRowKeys,createGreenQuerySemantics} from './green-query-index.mjs';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price.ts';

const SHA=/^[a-f0-9]{64}$/,GENERATION=/^gen_green_[1-9]\d*_[1-9]\d*$/,ID=/^green-\d+$/;
const hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const need=(value,reason)=>{if(!value)throw Error('green_generation_'+reason);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const FILES={details:'details.sqlite',query:'query.sqlite',semantics:'FILTER_SEMANTICS.json',fx:'FX_RECEIPT.json',
  context:'RUNTIME_CONTEXT.json',source:'SOURCE.json',normalized:'NORMALIZED.json',reconciliation:'RECONCILIATION.json',
  dispositions:'DISPOSITIONS.ndjson',manifest:'GENERATION.json'};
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

/** Materialize only verified preparation outputs. There are no rate, source,
 * encyclopedia or network clients here. Every normalized source ID is checked
 * against the sealed snapshot, including hidden and unpriced source rows. */
export async function buildGreenGeneration({context,normalizedSnapshot,sourceRoot,sourceIdentity,captureComplete,paginationProof,generationId,outputDirectory,
  preparedBatch,preparedBatches,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const receipt=context?.receipt;
  need(receipt?.version===1&&receipt.kind==='green-pricing-context-v1'&&receipt.market==='green'&&receipt.pricingMarket==='japan'
    &&SHA.test(context.receiptSha256??'')&&digest(receipt)===context.receiptSha256,'context');
  need(!Object.hasOwn(receipt,'greenBundledKnowledgeReceiptSha256')||SHA.test(receipt.greenBundledKnowledgeReceiptSha256??''),'bundled_knowledge_binding');
  need(normalizedSnapshot?.version===1&&Array.isArray(normalizedSnapshot.items)
    &&normalizedSnapshot.sourceCount===normalizedSnapshot.items.length&&normalizedSnapshot.updatedAt===receipt.sourceObservedAt
    &&digest(normalizedSnapshot)===receipt.sourceSnapshotSha256
    &&receipt.counts.sourceOffers===normalizedSnapshot.items.length,'normalized_source');
  need(GENERATION.test(generationId??'')&&path.isAbsolute(outputDirectory)
    &&/^catalog\/market-rebuild\/v1\/green\/runs\/[1-9]\d*\/[1-9]\d*\/source\/$/.test(sourceRoot??''),'scope');
  need(sourceIdentity&&/^[1-9]\d*$/.test(sourceIdentity.runId??'')&&/^[1-9]\d*$/.test(sourceIdentity.attempt??'')
    &&/^[a-f0-9]{40}$/.test(sourceIdentity.revision??'')
    &&sourceRoot==='catalog/market-rebuild/v1/green/runs/'+sourceIdentity.runId+'/'+sourceIdentity.attempt+'/source/'
    &&captureComplete===true&&object(paginationProof)&&paginationProof.rawRows===normalizedSnapshot.sourceCount,'source_authority');
  need(paginationProof.version===1&&paginationProof.kind==='green-declared-stock-pagination-proof-v1'
    &&SHA.test(paginationProof.scopeSha256??'')&&Number.isSafeInteger(paginationProof.pageSize)&&paginationProof.pageSize>0
    &&paginationProof.pageCount===Math.max(1,Math.ceil(paginationProof.rawRows/paginationProof.pageSize))
    &&paginationProof.providerReportedCount===paginationProof.rawRows&&paginationProof.uniqueSourceIds===paginationProof.rawRows
    &&['fixedRequestScope','stableTotalCount','exactPageCardinality','uniqueIds'].every(key=>paginationProof[key]===true)
    &&paginationProof.terminalOffset===(paginationProof.pageCount-1)*paginationProof.pageSize
    &&paginationProof.terminalRows===paginationProof.rawRows-paginationProof.terminalOffset
    &&paginationProof.upstreamAtomicSnapshot===false,'pagination_proof');
  need(Boolean(preparedBatch)!==Boolean(preparedBatches),'batches');
  const fx=receipt.fxBatch,sourceCollectionSha=receipt.sourceBinding?.sourceCollectionSha;
  need(SHA.test(sourceCollectionSha??'')&&fx?.receipt?.market==='japan'&&digest(fx.receipt)===fx.receiptSha256,'input_binding');
  const contextSha=context.receiptSha256,normalizedSha=receipt.sourceSnapshotSha256;
  const check=async()=>{await assertAuthority();need(digest(receipt)===contextSha&&digest(normalizedSnapshot)===normalizedSha,'inputs_changed');};
  await check();await fs.mkdir(outputDirectory,{mode:0o700});need(await fs.realpath(outputDirectory)===outputDirectory,'directory');
  const paths=Object.fromEntries(Object.entries(FILES).map(([key,name])=>[key,path.join(outputDirectory,name)]));
  const db=new DatabaseSync(paths.details,{allowExtension:false});let closed=false,done=false;
  const ledger=await fs.open(paths.dispositions,'wx',0o600);let ledgerClosed=false;
  const counts={sourceRows:normalizedSnapshot.items.length,processedRows:0,admittedRows:0,excludedRows:0,
    pricedRows:0,sellerOnlyRows:0,unpricedRows:0,unknownYearRows:0,missingPhotoRows:0,missingMakeModelRows:0,exclusions:{}};
  let deliveryCities,deliveryTariffVersion;const modelPairs=new Map();
  try{
    db.exec(`PRAGMA trusted_schema=OFF;PRAGMA journal_mode=DELETE;PRAGMA temp_store=FILE;
      CREATE TABLE expected(id TEXT PRIMARY KEY,source_offer_id TEXT NOT NULL,seen INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT NOT NULL,full_sha256 TEXT NOT NULL,projection_json TEXT NOT NULL,
        projection_sha256 TEXT NOT NULL,admitted INTEGER NOT NULL,year REAL,canonical_ordinal INTEGER UNIQUE);
      CREATE TABLE calculations(id TEXT PRIMARY KEY,json TEXT NOT NULL,sha256 TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE city_ledgers(id TEXT PRIMARY KEY,prices_gzip BLOB NOT NULL,sha256 TEXT NOT NULL) WITHOUT ROWID;
      BEGIN;`);
    const expect=db.prepare('INSERT INTO expected(id,source_offer_id) VALUES(?,?)');
    for(const offer of normalizedSnapshot.items){
      need(ID.test(offer?.id??'')&&offer.market==='japan'&&offer.sourceId==='akebono_green_japan_open'
        &&offer.id==='green-'+offer.sourceOfferId,'source_identity');expect.run(offer.id,offer.sourceOfferId);
    }
    const found=db.prepare('SELECT * FROM expected WHERE id=?'),seen=db.prepare('UPDATE expected SET seen=1 WHERE id=?');
    const put=db.prepare('INSERT INTO offers VALUES(?,?,?,?,?,?,?,NULL)'),putCalculation=db.prepare('INSERT INTO calculations VALUES(?,?,?)');
    const putCities=db.prepare('INSERT INTO city_ledgers VALUES(?,?,?)');
    for await(const batch of preparedBatch?[preparedBatch]:preparedBatches){
      await check();
      need(batch?.completed===true&&batch.kind==='green-pricing-batch-v1'&&batch.market==='green'&&batch.pricingMarket==='japan'
        &&batch.contextReceiptSha256===contextSha&&batch.sourceCollectionSha===sourceCollectionSha
        &&batch.runtimeSha===receipt.runtimeSha&&batch.sourceObservedAt===receipt.sourceObservedAt&&batch.pricingAsOf===receipt.pricingAsOf
        &&batch.networkAttempts===0&&batch.storageWrites===0&&batch.unsealedReads===0
        &&Array.isArray(batch.offers)&&Array.isArray(batch.dispositions)&&batch.offers.length===batch.dispositions.length,'pricing_batch');
      if(!deliveryCities){deliveryCities=structuredClone(batch.deliveryCities);deliveryTariffVersion=batch.deliveryTariffVersion;}
      need(same(deliveryCities,batch.deliveryCities)&&deliveryTariffVersion===batch.deliveryTariffVersion
        &&Array.isArray(deliveryCities)&&deliveryCities.length>0&&new Set(deliveryCities).size===deliveryCities.length,'delivery_binding');
      const cityKeys=[...deliveryCities,'__unquoted__'];
      for(let index=0;index<batch.offers.length;index++){
        const full=structuredClone(batch.offers[index]),disposition=batch.dispositions[index],expected=found.get(full.id);
        need(expected&&expected.seen===0&&expected.source_offer_id===full.sourceOfferId
          &&full.market==='japan'&&full.sourceId==='akebono_green_japan_open'&&full.offerType==='fixed'
          &&disposition?.id===full.id&&disposition.sourceOfferId===full.sourceOfferId
          &&typeof disposition.admitted==='boolean'&&['priced','seller_only','unpriced'].includes(disposition.state)
          &&typeof disposition.reason==='string'&&Array.isArray(disposition.missing),'prepared_identity');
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
        if(disposition.admitted){
          counts.admittedRows++;counts[disposition.state==='priced'?'pricedRows':disposition.state==='seller_only'?'sellerOnlyRows':'unpricedRows']++;
          if(!(full.year>0))counts.unknownYearRows++;if(!projection.cardImageUrl)counts.missingPhotoRows++;
          if(!full.make||!full.model)counts.missingMakeModelRows++;
          modelPairs.set(JSON.stringify([full.make,full.model]),{make:full.make,model:full.model});
        }else{counts.excludedRows++;counts.exclusions[disposition.reason]=(counts.exclusions[disposition.reason]||0)+1;}
        await ledger.writeFile(JSON.stringify({...disposition,decision:disposition.admitted?'admitted':'excluded',detailSha256:hash(fullJson),projectionSha256:hash(projectionJson)})+'\n');
      }
      db.exec('COMMIT;BEGIN;');await onProgress({phase:'green_preparing',...counts});
    }
    db.exec('COMMIT;');
    need(counts.processedRows===counts.sourceRows&&counts.admittedRows+counts.excludedRows===counts.sourceRows
      &&db.prepare('SELECT COUNT(*) n FROM expected WHERE seen=0').get().n===0,'reconciliation');
    need(deliveryCities&&deliveryTariffVersion,'delivery_binding');await check();await ledger.sync();await ledger.close();ledgerClosed=true;
    const semantics=createGreenQuerySemantics({modelPairs:[...modelPairs.values()],pricingAsOf:receipt.pricingAsOf,deliveryCities,deliveryTariffVersion});
    const binding={version:1,market:'green',generationId,sourceCollectionSha,contextReceiptSha256:contextSha,
      pricingReceiptSha256:fx.receiptSha256,filterSemanticsSha256:semantics.receiptSha256,pricingRuntimeSha:receipt.runtimeSha,
      sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf};
    const getCity=db.prepare('SELECT * FROM city_ledgers WHERE id=?'),setOrdinal=db.prepare('UPDATE offers SET canonical_ordinal=? WHERE id=?');
    const queryRows=async function*(){let ordinal=0;
      for(const saved of db.prepare('SELECT * FROM offers WHERE admitted=1 ORDER BY COALESCE(year,0) DESC,id COLLATE BINARY').iterate()){
        need(hash(saved.full_json)===saved.full_sha256&&hash(saved.projection_json)===saved.projection_sha256,'stored_offer');
        const full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json),city=getCity.get(full.id);
        const json=gunzipSync(city.prices_gzip).toString('utf8');need(hash(json)===city.sha256,'stored_cities');
        const prices=JSON.parse(json),base=prices.baseRub,baseLedger=base?digest(['green-calculation-v1',full.id,base,contextSha]):null;
        setOrdinal.run(ordinal,full.id);
        yield {projection,keys:buildGreenRowKeys(full),canonicalOrdinal:ordinal++,
          detailLocator:{version:1,file:'details.sqlite',id:full.id,sha256:saved.full_sha256},
          frozenPrice:{totalRub:base,ledgerSha256:baseLedger},
          cityPrices:Object.fromEntries(semantics.cityKeys.map(key=>[key,{totalRub:prices.values[key],
            ledgerSha256:base?digest(['green-city-calculation-v1',baseLedger,key,prices.patches[key]]):null}]))};
      }
    };
    db.exec('BEGIN;');const queryIndex=await buildGreenQueryIndex({filename:paths.query,binding,rows:queryRows(),
      expectedRows:counts.admittedRows,cityKeys:semantics.cityKeys,assertAuthority:check});db.exec('COMMIT;');
    db.exec('DROP TABLE expected;VACUUM;');need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','details_integrity');
    db.close();closed=true;
    const reconciliation={version:1,kind:'green-generation-reconciliation-v1',market:'green',generationId,minimumYear:null,
      ...counts,cityCount:semantics.cityKeys.length,cityPriceRows:counts.admittedRows*semantics.cityKeys.length,
      sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf,allInputRowsAccountedFor:true,
      sourceApiCalls:0,otherMarketsWritten:false,missingValuesInvented:false,published:false};
    const source={version:1,kind:'green-generation-source-v1',market:'green',sourceRoot,
      sourceIdentity:structuredClone(sourceIdentity),sourceCollectionSha,sourceObservedAt:receipt.sourceObservedAt,
      captureComplete:true,paginationProof:structuredClone(paginationProof)};
    const files={details:await sealFile(paths.details),query:queryIndex.file,
      semantics:await jsonFile(paths.semantics,semantics.receipt),fx:await jsonFile(paths.fx,fx),
      context:await jsonFile(paths.context,context),source:await jsonFile(paths.source,source),
      normalized:await jsonFile(paths.normalized,{version:1,kind:'green-normalized-source-v1',market:'green',sourceCollectionSha,
        sourceSnapshotSha256:normalizedSha,snapshot:normalizedSnapshot}),
      reconciliation:await jsonFile(paths.reconciliation,reconciliation),dispositions:await sealFile(paths.dispositions)};
    const manifest={version:1,schemaVersion:1,kind:'green-local-generation-v1',market:'green',vehicleMarket:'japan',minimumYear:null,
      generationId,source,sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf,pricingRuntimeSha:receipt.runtimeSha,
      contextReceiptSha256:contextSha,pricingReceiptSha256:fx.receiptSha256,sourceSnapshotSha256:normalizedSha,
      ...(receipt.greenBundledKnowledgeReceiptSha256===undefined?{}:{greenBundledKnowledgeReceiptSha256:receipt.greenBundledKnowledgeReceiptSha256}),
      filterSemanticsSha256:semantics.receiptSha256,queryIndex,files,rows:counts.admittedRows,sourceRows:counts.sourceRows,
      cityKeys:semantics.cityKeys,cityLedgerCodec:'gzip-green-city-prices-v1',canonicalOrder:'year-desc-id-v1',reconciliation,
      prepared:true,published:false,activationAuthorized:false};
    await check();for(const file of Object.values(files))await fs.chmod(path.join(outputDirectory,file.name),0o400);
    const descriptor=await jsonFile(paths.manifest,manifest);await fs.chmod(paths.manifest,0o400);done=true;
    await onProgress({phase:'green_generation_prepared',generationId,rows:counts.admittedRows,manifestSha256:descriptor.sha256});
    return {manifest,manifestSha256:descriptor.sha256,manifestPath:paths.manifest,paths,files,queryIndex,reconciliation};
  }finally{if(!closed)db.close();if(!ledgerClosed)await ledger.close();if(!done)await fs.rm(paths.manifest,{force:true});}
}
