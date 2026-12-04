import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync,gunzipSync} from 'node:zlib';
import {EncarDirectAdapter} from '../../apps/web/lib/catalog/adapters.ts';
import {isEncarNonCashContract} from '../../apps/web/lib/catalog/encar-sale-contract.ts';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price.ts';
import {catalogDisplayGroup,catalogDisplayPrice} from '../../apps/web/lib/catalog/display-order.ts';
import {catalogPowerBand} from '../../apps/web/lib/catalog/power-mix.ts';
import {normalizePaidEncarOffer} from '../lib/paid-encar-offer.mjs';
import {attachKoreaSavedPhotos} from './korea-offer-photos.mjs';
import {attachKoreaPaidPrice} from './korea-offer-price.mjs';
import {reportOfferId,REPORT_MAX_BYTES,REPORT_MAX_ROWS} from '../catalog-prepare-paid-encar-reports.mjs';
import {validateKoreaSourceIdentity,validateKoreaSourceRecord,koreaSourceBytes,koreaSourceRoot} from './korea-contract.mjs';
import {koreaGenerationRoot} from './korea-state.mjs';
import {buildKoreaQueryIndex} from './korea-query-index.mjs';

const SHA=/^[a-f0-9]{64}$/;
const need=(value,code)=>{if(!value)throw Error('korea_generation_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const OUTPUTS={details:'details.sqlite',query:'query.sqlite',reports:'reports.sqlite',semantics:'FILTER_SEMANTICS.json',
  fx:'FX_RECEIPT.json',context:'RUNTIME_CONTEXT.json',source:'SOURCE.json',dispositions:'DISPOSITIONS.ndjson',
  reconciliation:'RECONCILIATION.json',manifest:'GENERATION.json'};
const time=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
async function sealFile(filename){
  const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink(),'file_type');
  const sha=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(filename)){sha.update(chunk);bytes+=chunk.length;}
  const after=await fs.lstat(filename);need(before.ino===after.ino&&before.dev===after.dev&&before.mtimeMs===after.mtimeMs&&bytes===after.size,'file_changed');
  return {name:path.basename(filename),bytes,sha256:sha.digest('hex')};
}
async function writeJson(filename,value){await fs.writeFile(filename,JSON.stringify(value),{flag:'wx',mode:0o600});return sealFile(filename);}
function block(value){need(value===undefined||value===null||object(value),'report_block');return value??null;}
function sourceDecision(raw,observedAt){
  const data=raw?.data,id=String(raw?.inner_id??'');
  need(/^\d{1,20}$/.test(id)&&object(data)&&String(data.inner_id)===id,'source_identity');
  if(raw.change_type==='removed'||data.for_sale===0||data.for_sale===false)return 'supplier_removed';
  if(data.advertisement_type!==undefined&&data.advertisement_type!=='Продажа')return 'not_sale';
  if(data.sales_status!==undefined&&data.sales_status!=='Доступно')return 'not_available';
  if(isEncarNonCashContract(data))return 'non_cash_contract';
  if(data.is_duplicate===true)return 'supplier_duplicate';
  const year=Number(data.year);
  if(!Number.isSafeInteger(year)||year<1900)return 'year_unknown';
  if(year<2015)return 'year_before_2015';
  if(year>new Date(observedAt).getUTCFullYear()+1)return 'future_year';
  if(data.currency!==undefined&&data.currency!==null&&data.currency!=='KRW')return 'currency_not_krw';
  if(data.price!==undefined&&data.price!==null&&data.price!==''&&(!Number.isSafeInteger(Number(data.price))||Number(data.price)<0))return 'invalid_cash_price';
  return null;
}
function orderKeys(row){
  const group=catalogDisplayGroup(row),freshness=Date.parse(String(row.auctionDate||row.sourcePublishedAt||row.firstSeenAt||row.updatedAt||''))||0;
  return [Number(calculatedCatalogPrice(row)>0),group,group===2?catalogDisplayPrice(row):0,
    group===2?0:Number(catalogPowerBand(row)==='low'),freshness,String(row.updatedAt||'')];
}

/** Raw report blocks are staged in SQLite, not in a second in-memory market.
 * Buckets preserve the paid-v1 reader's shape and never trim history rows. */
function writeReports(database,filename,identity,count){
  let depth=2;
  const prefixes=()=>database.prepare('SELECT DISTINCT substr(id,1,?) prefix FROM report_source ORDER BY prefix').all(depth).map(row=>row.prefix);
  const selected=(prefix,kind)=>database.prepare('SELECT id,source_offer_id,history_json,inspection_json,diagnosis_json FROM report_source WHERE substr(id,1,?)=? ORDER BY id').all(depth,prefix)
    .map(row=>kind==='history'?{offerId:row.id,sourceOfferId:row.source_offer_id,history:JSON.parse(row.history_json)}
      :{offerId:row.id,sourceOfferId:row.source_offer_id,inspection:JSON.parse(row.inspection_json),diagnosis:JSON.parse(row.diagnosis_json)});
  const body=(prefix,kind,rows)=>({version:1,provider:'auto_api_encar',observedAt:identity.observedAt,observedAtMs:identity.observedAtMs,kind,prefix,rows});
  for(;;depth++){
    need(depth<=24,'report_single_row_size');let fits=true;
    for(const prefix of prefixes()){
      if(database.prepare('SELECT COUNT(*) n FROM report_source WHERE substr(id,1,?)=?').get(depth,prefix).n>REPORT_MAX_ROWS){fits=false;break;}
      for(const kind of ['history','inspection'])if(Buffer.byteLength(JSON.stringify(body(prefix,kind,selected(prefix,kind))))>REPORT_MAX_BYTES){fits=false;break;}
      if(!fits)break;
    }
    if(fits)break;
  }
  const complete={...identity,bucketPrefixLength:depth,rowCount:count,history:{},inspection:{}};
  const db=new DatabaseSync(filename,{allowExtension:false});
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE; CREATE TABLE reports(kind TEXT NOT NULL,prefix TEXT NOT NULL,json TEXT NOT NULL,sha256 TEXT NOT NULL,PRIMARY KEY(kind,prefix)) WITHOUT ROWID; BEGIN;');
    const put=db.prepare('INSERT INTO reports VALUES(?,?,?,?)');
    for(const prefix of prefixes())for(const kind of ['history','inspection']){
      const rows=selected(prefix,kind),json=JSON.stringify(body(prefix,kind,rows));
      complete[kind][prefix]={count:rows.length,sha256:digest(rows)};put.run(kind,prefix,json,hash(json));
    }
    const json=JSON.stringify(complete);put.run('complete','',json,hash(json));db.exec('COMMIT;');
    need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','report_integrity');
  }finally{db.close();}
  return complete;
}

/** Offline preparation uses the exact source/context and the caller's pinned
 * formula adapter. This module never fetches rates, suppliers or shared state. */
export async function buildKoreaGeneration({source,context,fxBatch,semanticModels,generationId,outputDirectory,
  prepareOffer,prepareOffers,createSemantics,deliveryTariff,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const identity=validateKoreaSourceIdentity(source?.identity),complete=validateKoreaSourceRecord(source?.complete,identity,'complete');
  need(typeof source.rows==='function'&&typeof source.assertComplete==='function'&&SHA.test(source.receiptSha256??'')
    &&hash(koreaSourceBytes(complete))===source.receiptSha256&&source.sourceObservedAt===complete.completedAt,'source');
  koreaGenerationRoot(generationId);
  need(path.isAbsolute(outputDirectory)&&Array.isArray(semanticModels)&&(typeof prepareOffer==='function'||typeof prepareOffers==='function')
    &&typeof createSemantics==='function'&&typeof deliveryTariff?.version==='string'&&typeof deliveryTariff.quote==='function','arguments');
  const receipt=context?.receipt,fx=fxBatch?.receipt;
  need(receipt?.market==='korea'&&SHA.test(context.receiptSha256??'')&&digest(receipt)===context.receiptSha256
    &&SHA.test(receipt.calculationVersion??'')&&SHA.test(receipt.encyclopedia?.indexSha256??'')&&Array.isArray(receipt.files),'context');
  need(fx?.market==='korea'&&time(fx.pricingAsOf)&&SHA.test(fxBatch.receiptSha256??'')&&digest(fx)===fxBatch.receiptSha256,'fx');
  const contextSeal=context.receiptSha256,fxSeal=fxBatch.receiptSha256,sourceSeal=source.receiptSha256;
  const check=async()=>{await assertAuthority();await source.assertComplete();need(hash(koreaSourceBytes(source.complete))===sourceSeal
    &&digest(receipt)===contextSeal&&digest(fx)===fxSeal,'inputs_changed');};
  const preliminary=createSemantics({models:semanticModels,modelPairs:[],pricingAsOf:fx.pricingAsOf});
  const cities=preliminary.cities,cityKeys=preliminary.cityKeys;
  need(Array.isArray(cities)&&cities.length>0&&Array.isArray(cityKeys)&&cityKeys.length===cities.length
    &&JSON.stringify(cityKeys)===JSON.stringify(cities.map(city=>city.key)),'cities');
  await check();await fs.mkdir(outputDirectory,{mode:0o700});need(await fs.realpath(outputDirectory)===outputDirectory,'directory');
  const paths=Object.fromEntries(Object.entries(OUTPUTS).map(([key,name])=>[key,path.join(outputDirectory,name)]));
  const db=new DatabaseSync(paths.details,{allowExtension:false});let closed=false,done=false;
  const dispositions=await fs.open(paths.dispositions,'wx',0o600);let ledgerClosed=false;
  const counts={sourceRows:0,admittedRows:0,excludedRows:0,identicalDuplicateRows:0,pricedRows:0,sellerOnlyRows:0,unpricedRows:0,
    paidPriceVerifiedRows:0,belowLegacyThresholdRows:0,sellerStatusVerifiedRows:0,
    missingPhotoRows:0,historyPresent:0,historyMissing:0,inspectionPresent:0,diagnosisPresent:0,exclusions:{},maxCityMapJsonBytes:0};
  const modelPairs=new Map(),adapter=new EncarDirectAdapter();
  const pricingContext={context,fxBatch,cities,sourceObservedAt:source.sourceObservedAt};
  const exclude=async(entry,reason)=>{need(typeof reason==='string'&&/^[a-z][a-z0-9_]{1,100}$/.test(reason),'exclusion_reason');
    counts.excludedRows++;counts.exclusions[reason]=(counts.exclusions[reason]??0)+1;
    await dispositions.writeFile(JSON.stringify({id:entry.id,sourceOfferId:entry.sourceOfferId,sourceSha256:entry.sourceSha256,decision:'excluded',reason})+'\n');};
  try{
    db.exec(`PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE; PRAGMA temp_store=FILE;
      CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT NOT NULL,full_sha256 TEXT NOT NULL,projection_json TEXT NOT NULL,projection_sha256 TEXT NOT NULL,canonical_ordinal INTEGER UNIQUE);
      CREATE TABLE city_ledgers(id TEXT PRIMARY KEY,patches_gzip BLOB NOT NULL,patches_sha256 TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE source_seen(id TEXT PRIMARY KEY,sha256 TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE ordering(id TEXT PRIMARY KEY,calculated INTEGER,display_group INTEGER,expensive_price REAL,low_power INTEGER,freshness REAL,updated_at TEXT);
      CREATE TABLE report_source(id TEXT PRIMARY KEY,source_offer_id TEXT NOT NULL,history_json TEXT NOT NULL,inspection_json TEXT NOT NULL,diagnosis_json TEXT NOT NULL) WITHOUT ROWID; BEGIN;`);
    const seen=db.prepare('SELECT sha256 FROM source_seen WHERE id=?'),see=db.prepare('INSERT INTO source_seen VALUES(?,?)');
    const put=db.prepare('INSERT INTO offers VALUES(?,?,?,?,?,NULL)'),putCity=db.prepare('INSERT INTO city_ledgers VALUES(?,?,?)');
    const putOrder=db.prepare('INSERT INTO ordering VALUES(?,?,?,?,?,?,?)'),putReport=db.prepare('INSERT INTO report_source VALUES(?,?,?,?,?)');
    let pending=[];
    const flush=async()=>{
      if(!pending.length)return;
      const prepared=prepareOffers?await prepareOffers(pending.map(entry=>entry.offer),pricingContext)
        :await Promise.all(pending.map(entry=>prepareOffer(entry.offer,pricingContext)));
      need(Array.isArray(prepared)&&prepared.length===pending.length,'pricing_batch');
      for(let index=0;index<prepared.length;index++){
        const result=prepared[index],entry=pending[index];
        if(result?.excluded){await exclude(entry,result.excluded);continue;}
        const {full,projection,cityPatches}=result??{};
        need(full?.market==='korea'&&full.sourceId==='encar_direct'&&full.id===entry.id&&String(full.sourceOfferId)===entry.sourceOfferId
          &&full.operational?.provider==='auto_api_encar'&&full.year>=2015&&projection?.market==='korea'&&projection.id===entry.id
          &&projection.year===full.year&&object(cityPatches)&&JSON.stringify(Object.keys(cityPatches))===JSON.stringify(cityKeys),'prepared_identity');
        const paidPrice=Number(entry.raw.data.price);
        if(paidPrice>0){
          need(full.sourcePrice===paidPrice,'paid_price_changed');
          counts.paidPriceVerifiedRows++;if(paidPrice<100000)counts.belowLegacyThresholdRows++;
        }
        const sellerOnly=!(projection.totalRub>0)&&projection.sellerPriceRub>0;
        if(sellerOnly||full.catalogPricingMode==='seller'||projection.catalogPricingMode==='seller'){
          const sellerPrice=full.sellerPriceRub??null;
          // The adapter owns normalization. Refuse inconsistent saved detail
          // and list status before writing either; preserve genuine unknowns.
          need(full.catalogPricingMode==='seller'&&projection.catalogPricingMode==='seller'
            &&full.totalRub===null&&projection.totalRub===null
            &&full.calculationStatus==='needs_data'&&projection.calculationStatus==='needs_data'
            &&(sellerPrice===null||Number.isFinite(sellerPrice)&&sellerPrice>=0)
            &&(projection.sellerPriceRub??null)===sellerPrice,'seller_status');
          if(sellerOnly)counts.sellerStatusVerifiedRows++;
        }
        const binding={provider:'auto_api_encar',observedAt:source.sourceObservedAt,run:identity.runId,attempt:identity.attempt,
          sourceReceiptSha256:sourceSeal,generationId};
        full.operational={...full.operational,paidEncarReportSnapshot:binding};
        const fullJson=JSON.stringify(full),projectionJson=JSON.stringify(projection),mapJson=JSON.stringify(cityPatches);
        const fullSha=hash(fullJson),projectionSha=hash(projectionJson),packed=gzipSync(mapJson,{level:1});
        need(gunzipSync(packed).toString('utf8')===mapJson,'city_readback');
        for(const patch of Object.values(cityPatches))need(object(patch?.offer)&&(projection.totalRub==null||Number.isSafeInteger(patch.offer.totalRub)&&patch.offer.totalRub>0),'city_price');
        put.run(full.id,fullJson,fullSha,projectionJson,projectionSha);putCity.run(full.id,packed,hash(mapJson));
        putOrder.run(full.id,...orderKeys(projection));
        const report={history:block(entry.raw.data.history),inspection:block(entry.raw.data.inspection),diagnosis:block(entry.raw.data.diagnosis)};
        putReport.run(full.id,entry.sourceOfferId,JSON.stringify(report.history),JSON.stringify(report.inspection),JSON.stringify(report.diagnosis));
        counts[report.history===null?'historyMissing':'historyPresent']++;if(report.inspection!==null)counts.inspectionPresent++;if(report.diagnosis!==null)counts.diagnosisPresent++;
        counts.admittedRows++;counts[projection.totalRub>0?'pricedRows':projection.sellerPriceRub>0?'sellerOnlyRows':'unpricedRows']++;
        if(!projection.cardImageUrl)counts.missingPhotoRows++;counts.maxCityMapJsonBytes=Math.max(counts.maxCityMapJsonBytes,Buffer.byteLength(mapJson));
        modelPairs.set(JSON.stringify([projection.make,projection.model]),{make:projection.make,model:projection.model});
        await dispositions.writeFile(JSON.stringify({id:entry.id,sourceOfferId:entry.sourceOfferId,sourceSha256:entry.sourceSha256,
          decision:'admitted',detailSha256:fullSha,projectionSha256:projectionSha})+'\n');
      }
      pending=[];db.exec('COMMIT; BEGIN;');await check();
      await onProgress({phase:'korea_preparing',sourceRows:counts.sourceRows,admittedRows:counts.admittedRows,excludedRows:counts.excludedRows});
    };
    for await(const raw of source.rows()){
      counts.sourceRows++;need(counts.sourceRows<=complete.count,'source_count');
      const sourceOfferId=String(raw?.inner_id??''),id=reportOfferId(sourceOfferId),sourceSha256=digest(raw),entry={id,sourceOfferId,sourceSha256,raw};
      const reason=sourceDecision(raw,source.sourceObservedAt),previous=seen.get(id);
      if(previous){need(previous.sha256===sourceSha256,'conflicting_source_duplicate');counts.identicalDuplicateRows++;
        await dispositions.writeFile(JSON.stringify({id,sourceOfferId,sourceSha256,decision:'identical_duplicate'})+'\n');continue;}
      see.run(id,sourceSha256);
      if(reason){await exclude(entry,reason);continue;}
      const offer=normalizePaidEncarOffer(raw.data,{id:sourceOfferId,observedAt:source.sourceObservedAt,adapter});
      if(!offer){await exclude(entry,'normalization_unavailable');continue;}
      need(offer.id===id&&offer.market==='korea'&&offer.sourceId==='encar_direct','normalized_identity');
      attachKoreaPaidPrice(offer,raw.data);
      attachKoreaSavedPhotos(offer,raw.data);
      pending.push({...entry,offer});if(pending.length===64)await flush();
    }
    await flush();db.exec('COMMIT;');
    need(counts.sourceRows===complete.count&&counts.sourceRows===counts.admittedRows+counts.excludedRows+counts.identicalDuplicateRows
      &&counts.admittedRows>0&&counts.sellerStatusVerifiedRows===counts.sellerOnlyRows,'reconciliation');
    await check();await dispositions.sync();await dispositions.close();ledgerClosed=true;
    const semantics=createSemantics({models:semanticModels,modelPairs:[...modelPairs.values()],pricingAsOf:fx.pricingAsOf});
    need(JSON.stringify(semantics.cityKeys)===JSON.stringify(cityKeys),'cities_changed');
    const editorial=receipt.files.find(file=>file.file==='data/catalog-editorial/current.json');need(SHA.test(editorial?.sha256??''),'editorial_context');
    const queryBinding={version:1,market:'korea',generationId,sourceSha256:sourceSeal,sourceRunId:identity.runId,sourceAttempt:identity.attempt,
      sourceReceiptSha256:sourceSeal,sourceObservedAt:source.sourceObservedAt,pricingReceiptSha256:fxSeal,calculationVersion:receipt.calculationVersion,
      encyclopediaSha256:receipt.encyclopedia.indexSha256,editorialSha256:editorial.sha256,
      deliveryTariffSha256:digest({version:deliveryTariff.version,quotes:cities.map(city=>[city.key,deliveryTariff.quote(city.city)])}),
      filterSemanticsSha256:semantics.receiptSha256,pricingAsOf:fx.pricingAsOf};
    const get=db.prepare('SELECT * FROM offers WHERE id=?'),getCities=db.prepare('SELECT * FROM city_ledgers WHERE id=?');
    const setOrdinal=db.prepare('UPDATE offers SET canonical_ordinal=? WHERE id=?');
    const rows=async function*(){let ordinal=0;
      for(const {id} of db.prepare('SELECT id FROM ordering ORDER BY calculated DESC,display_group ASC,expensive_price ASC,low_power DESC,freshness DESC,updated_at DESC,id COLLATE BINARY').iterate()){
        const saved=get.get(id),ledger=getCities.get(id);need(hash(saved.full_json)===saved.full_sha256&&hash(saved.projection_json)===saved.projection_sha256,'detail_changed');
        const full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json),packed=gunzipSync(ledger.patches_gzip).toString('utf8');
        need(hash(packed)===ledger.patches_sha256,'city_changed');const patches=JSON.parse(packed),base=projection.totalRub?digest(full.calculationSnapshot):null;
        const cityPrices=Object.fromEntries(cityKeys.map(key=>[key,{totalRub:projection.totalRub?patches[key].offer.totalRub:null,
          ledgerSha256:projection.totalRub?digest(['korea-city-ledger-v1',base,digest(patches[key])]):null}]));
        setOrdinal.run(ordinal,id);yield {projection,keys:semantics.buildRowKeys(projection),canonicalOrdinal:ordinal++,
          detailLocator:{version:1,file:OUTPUTS.details,id,sha256:saved.full_sha256},frozenPrice:{totalRub:projection.totalRub??null,ledgerSha256:base},cityPrices};
      }
    };
    db.exec('BEGIN;');const queryIndex=await buildKoreaQueryIndex({filename:paths.query,binding:queryBinding,rows:rows(),expectedRows:counts.admittedRows,cityKeys,assertAuthority:check});db.exec('COMMIT;');
    const reportComplete=writeReports(db,paths.reports,{version:1,provider:'auto_api_encar',observedAt:source.sourceObservedAt,
      observedAtMs:Date.parse(source.sourceObservedAt),sourceRunId:identity.runId,sourceRunAttempt:identity.attempt},counts.admittedRows);
    db.exec('DROP TABLE source_seen; DROP TABLE ordering; DROP TABLE report_source; VACUUM;');
    need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','details_integrity');db.close();closed=true;await check();
    const reconciliation={version:1,kind:'korea-generation-reconciliation-v1',market:'korea',generationId,minimumYear:2015,
      sourceObservedAt:source.sourceObservedAt,pricingAsOf:fx.pricingAsOf,...counts,cityCount:cityKeys.length,cityPriceRows:counts.admittedRows*cityKeys.length,
      sourceComplete:true,allInputRowsAccountedFor:true,sourceApiCalls:0,otherMarketsWritten:false,encyclopediaWritten:false,
      reportRows:reportComplete.rowCount,missingValuesInvented:false,published:false};
    const files={details:await sealFile(paths.details),reports:await sealFile(paths.reports),
      semantics:await writeJson(paths.semantics,semantics.receipt),fx:await writeJson(paths.fx,{receipt:fx,receiptSha256:fxSeal}),
      context:await writeJson(paths.context,{receipt,receiptSha256:contextSeal}),
      source:await writeJson(paths.source,{identity,complete,receiptSha256:sourceSeal,sourceRoot:koreaSourceRoot(identity)}),
      dispositions:await sealFile(paths.dispositions),reconciliation:await writeJson(paths.reconciliation,reconciliation)};
    const manifest={version:1,schemaVersion:1,kind:'korea-local-generation-v1',market:'korea',minimumYear:2015,generationId,
      sourceObservedAt:source.sourceObservedAt,pricingAsOf:fx.pricingAsOf,pricingRuntimeSha:receipt.runtimeSha,calculationVersion:receipt.calculationVersion,
      source:{identity,receiptSha256:sourceSeal,sourceRoot:koreaSourceRoot(identity)},contextReceiptSha256:contextSeal,pricingReceiptSha256:fxSeal,
      filterSemanticsSha256:semantics.receiptSha256,queryIndex,files,rows:counts.admittedRows,sourceRows:counts.sourceRows,cityKeys,
      cityLedgerCodec:'gzip-city-map-v1',cityLedgerFormat:'ready-patch-with-lines-v1',maxCityMapJsonBytes:counts.maxCityMapJsonBytes,
      canonicalOrder:'runtime-display-price-power-freshness-id-v1',reportCompleteSha256:digest(reportComplete),reconciliation,
      prepared:true,published:false,activationAuthorized:false};
    for(const file of Object.values(files))await fs.chmod(path.join(outputDirectory,file.name),0o400);
    const descriptor=await writeJson(paths.manifest,manifest);await fs.chmod(paths.manifest,0o400);done=true;
    await onProgress({phase:'korea_generation_prepared',generationId,rows:counts.admittedRows,manifestSha256:descriptor.sha256});
    return {manifest,manifestSha256:descriptor.sha256,manifestPath:paths.manifest,paths,reconciliation,files,queryIndex};
  }finally{
    if(!closed)db.close();if(!ledgerClosed)await dispositions.close();
    if(!done)await fs.rm(paths.manifest,{force:true});
  }
}
