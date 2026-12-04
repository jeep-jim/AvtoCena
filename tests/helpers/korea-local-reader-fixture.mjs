import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync} from 'node:zlib';
import {buildKoreaQueryIndex} from '../../scripts/catalog-next/korea-query-index.mjs';
import {createKoreaQuerySemantics} from '../../scripts/catalog-next/korea-query-semantics.mjs';
import {DELIVERY_TARIFF_VERSION, quoteCityDelivery} from '../../apps/web/lib/catalog/city-delivery.ts';

export const observedAt = '2026-12-03T06:00:00.000Z';
export const pricingAsOf = '2026-12-03T07:00:00.000Z';
export const calculationVersion = 'b'.repeat(64);
export const hash = value => createHash('sha256').update(value).digest('hex');
export const jsonHash = value => hash(JSON.stringify(value));
export const scope = {platform:'encar', endpoint:'offers', year_from:2015, for_sale:1};

// Also injectable into the controller's real generation builder. The producer
// owns source normalization; only this exact runtime owns filter/city semantics.
export function runtimeKoreaGenerationCallbacks() {
  return {createSemantics:createKoreaQuerySemantics,
    deliveryTariff:{version:DELIVERY_TARIFF_VERSION, quote:city=>quoteCityDelivery(city,'korea')}};
}

export function koreaRow(lot, changes = {}) {
  lot = String(lot);
  const totalRub = 2_000_000 + Number(lot) % 1000 * 100;
  return {id:hash('encar_direct:' + lot).slice(0,24), market:'korea', sourceId:'encar_direct', sourceOfferId:lot,
    make:'Hyundai', model:'Avante', year:2015, mileageKm:42_000, status:'active', offerType:'fixed', priceMode:'fixed',
    sourcePrice:15_000_000, sourceCurrency:'KRW', engineCc:1591, powerHp:150, powerKw:150/1.35962,
    icePowerKw:150/1.35962, utilizationPowerKw:150/1.35962, powertrainKind:'combustion', fuel:'petrol',
    transmission:'automatic', drive:'fwd', bodyType:'sedan', color:'white',
    firstSeenAt:observedAt, updatedAt:observedAt, sourcePublishedAt:observedAt,
    totalRub, publicVisibleRub:totalRub, calculationStatus:'ready', cardProjectionVersion:3,
    publicSpecificationVerified:true, cardImageUrl:'https://ci.encar.com/carpicture/carpicture01/pic_fixture.jpg',
    images:[{id:'fixture',url:'https://ci.encar.com/carpicture/carpicture01/pic_fixture.jpg',size:0,mimeType:'image/jpeg'}],
    vin:'PRIVATE-VIN', frameNumber:'PRIVATE-FRAME',
    operational:{provider:'auto_api_encar',lastSeenAt:observedAt},
    calculationSnapshot:{calculationVersion, pricingAsOf, pricingConfidence:'verified',
      customs:{status:'ready'}, priceIncludesAllCustoms:true,
      marketConfig:{rfDeliveryRub:0,percentExpenses:[]},
      deliveryQuote:{city:'Владивосток',status:'estimated',amountRub:0},
      deliveryPricingBasis:{subtotalRub:totalRub,deliveryRub:0,percentTotal:0},
      breakdown:[{id:'car',title:'Автомобиль',amountRub:totalRub,kind:'car',amountType:'fixed'},
        {id:'rf-delivery',title:'Доставка по РФ',amountRub:0,kind:'logistics',amountType:'fixed'}]},
    ...changes};
}

/** These are deliberately prepared scalar fixtures. The reader must assemble
 * their saved ledger, never invoke an engine to recreate a matching value. */
export function prepareFixtureOffer(input, cities) {
  const full = structuredClone(input), projection = structuredClone(input);
  const cityPatches = Object.fromEntries(cities.map(({key,city},index)=>{
    const amountRub = key === '__unquoted__' ? 0 : index * 7_000;
    const target = full.totalRub + amountRub;
    const line = {id:'rf-delivery',title:'Доставка по РФ: '+city,amountRub,kind:'logistics',amountType:'fixed'};
    return [key,{offer:{totalRub:target,publicVisibleRub:target,deliveryCity:city},
      snapshot:{deliveryQuote:{city,status:key==='__unquoted__'?'needs_quote':'estimated',amountRub},
        deliveryPricingBasis:{subtotalRub:target,deliveryRub:amountRub,percentTotal:0}},
      breakdownPatch:{replace:[line],order:['car','rf-delivery']}}];
  }));
  return {full,projection,cityPatches};
}

async function seal(filename) {
  const bytes = await fs.readFile(filename);
  await fs.chmod(filename,0o400);
  return {name:path.basename(filename),bytes:bytes.length,sha256:hash(bytes)};
}

export async function writeKoreaFixtureGeneration(root,{run='47000000001',attempt='1',offers=[koreaRow('42196907')],history,depth=2}={}) {
  const generationId = `gen_korea_${run}_${attempt}`;
  const directory = path.join(root,'generations',generationId);
  await fs.mkdir(directory,{recursive:true});
  const semantics = createKoreaQuerySemantics({pricingAsOf,modelPairs:offers,
    models:[{make:'Hyundai',model:'Avante',aliases:['Аванте'],makeAliases:[],popularityDecile:2},
      {make:'Kia',model:'K5',aliases:[],makeAliases:[],popularityDecile:2}]});
  const identity = {version:2,market:'korea',provider:'auto_api_encar',runId:run,attempt,producerSha:'a'.repeat(40),scope,scopeSha256:jsonHash(scope)};
  const sourceReceiptSha256 = jsonHash({identity,offers});
  const fxReceipt = {version:1,market:'korea',pricingAsOf,observedAt:pricingAsOf,rates:{
    KRW:{currency:'KRW',effectiveRate:0.065,rateDate:'2026-12-03'},
    EUR:{currency:'EUR',effectiveRate:95,rateDate:'2026-12-03'},
    USD:{currency:'USD',effectiveRate:85,rateDate:'2026-12-03'},
    RUB:{currency:'RUB',effectiveRate:1,rateDate:'2026-12-03'}}};
  const pricingReceiptSha256 = jsonHash(fxReceipt);
  const binding = {version:1,market:'korea',generationId,sourceRunId:run,sourceAttempt:attempt,
    sourceReceiptSha256,sourceSha256:sourceReceiptSha256,sourceObservedAt:observedAt,pricingAsOf,
    pricingReceiptSha256,calculationVersion,encyclopediaSha256:'c'.repeat(64),editorialSha256:'d'.repeat(64),
    deliveryTariffSha256:'e'.repeat(64),filterSemanticsSha256:semantics.receiptSha256};
  const detailsFile = path.join(directory,'details.sqlite'), details = new DatabaseSync(detailsFile);
  details.exec('CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT,full_sha256 TEXT,projection_json TEXT,projection_sha256 TEXT); CREATE TABLE city_ledgers(id TEXT PRIMARY KEY,patches_gzip BLOB,patches_sha256 TEXT);');
  const put = details.prepare('INSERT INTO offers VALUES(?,?,?,?,?)'), putCity = details.prepare('INSERT INTO city_ledgers VALUES(?,?,?)');
  const rows = [];
  for (const [ordinal,input] of offers.entries()) {
    const {full,projection,cityPatches} = prepareFixtureOffer(input,semantics.cities);
    const fullJson = JSON.stringify(full), projectionJson=JSON.stringify(projection), patchJson=JSON.stringify(cityPatches);
    put.run(full.id,fullJson,hash(fullJson),projectionJson,hash(projectionJson));
    putCity.run(full.id,gzipSync(patchJson),hash(patchJson));
    rows.push({projection,keys:semantics.buildRowKeys(projection),canonicalOrdinal:ordinal,
      detailLocator:{version:1,file:'details.sqlite',id:full.id,sha256:hash(fullJson)},
      frozenPrice:{totalRub:full.totalRub,ledgerSha256:jsonHash(full.calculationSnapshot)},
      cityPrices:Object.fromEntries(semantics.cityKeys.map(key=>[key,{totalRub:cityPatches[key].offer.totalRub,ledgerSha256:jsonHash(cityPatches[key])}]))});
  }
  details.close();
  const queryIndex = await buildKoreaQueryIndex({filename:path.join(directory,'query.sqlite'),binding,rows,expectedRows:rows.length,cityKeys:semantics.cityKeys});
  const reportFile=path.join(directory,'reports.sqlite'),reports=new DatabaseSync(reportFile);
  reports.exec('CREATE TABLE reports(kind TEXT,prefix TEXT,json TEXT,sha256 TEXT,PRIMARY KEY(kind,prefix));');
  const reportPut=reports.prepare('INSERT INTO reports VALUES(?,?,?,?)');
  const complete={version:1,provider:'auto_api_encar',observedAt,observedAtMs:Date.parse(observedAt),
    sourceRunId:run,sourceRunAttempt:attempt,bucketPrefixLength:depth,rowCount:offers.length,history:{},inspection:{}};
  for(const kind of ['history','inspection']){
    const buckets=new Map();
    for(const offer of offers){
      const prefix=offer.id.slice(0,depth),bucket=buckets.get(prefix)||[];
      bucket.push({offerId:offer.id,sourceOfferId:offer.sourceOfferId,...(kind==='history'
        ?{history:history===undefined?{own_damage_count:0,own_damage_cost_won:0,other_damage_count:2,other_damage_cost_won:5404724,flood_partial_loss_count:null}:history}
        :{inspection:{accident:false,simple_repair:true},diagnosis:null})});
      buckets.set(prefix,bucket);
    }
    for(const [prefix,items] of buckets){
      items.sort((a,b)=>a.offerId.localeCompare(b.offerId));
      complete[kind][prefix]={count:items.length,sha256:jsonHash(items)};
      const json=JSON.stringify({version:1,provider:'auto_api_encar',observedAt,observedAtMs:Date.parse(observedAt),kind,prefix,rows:items});
      reportPut.run(kind,prefix,json,hash(json));
    }
  }
  const reportJson=JSON.stringify(complete);reportPut.run('complete','',reportJson,hash(reportJson));reports.close();
  await fs.writeFile(path.join(directory,'FILTER_SEMANTICS.json'),JSON.stringify(semantics.receipt));
  await fs.writeFile(path.join(directory,'FX_RECEIPT.json'),JSON.stringify({receipt:fxReceipt,receiptSha256:pricingReceiptSha256}));
  const files={details:await seal(detailsFile),reports:await seal(reportFile),semantics:await seal(path.join(directory,'FILTER_SEMANTICS.json')),fx:await seal(path.join(directory,'FX_RECEIPT.json'))};
  const manifest={version:1,schemaVersion:1,kind:'korea-local-generation-v1',market:'korea',minimumYear:2015,generationId,
    sourceObservedAt:observedAt,pricingAsOf,calculationVersion,source:{identity,receiptSha256:sourceReceiptSha256},
    contextReceiptSha256:'f'.repeat(64),pricingReceiptSha256,filterSemanticsSha256:semantics.receiptSha256,
    queryIndex,files,cityKeys:semantics.cityKeys,cityLedgerCodec:'gzip-city-map-v1'};
  const raw=JSON.stringify(manifest);await fs.writeFile(path.join(directory,'GENERATION.json'),raw,{mode:0o400});
  return {root,directory,manifest,manifestSha256:hash(raw),reference:{generationId,manifestSha256:hash(raw)},offers,semantics,complete};
}

export async function acceptKoreaFixture(root,current,rollback=null) {
  const filename=path.join(root,'accepted.next.json');
  await fs.writeFile(filename,JSON.stringify({version:1,kind:'korea-local-accepted-v1',market:'korea',current:current.reference||current,rollback:rollback?(rollback.reference||rollback):null}));
  await fs.rename(filename,path.join(root,'accepted.json'));
}

export async function koreaFixture(t,options={}) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'korea-local-reader-'));
  const built=await writeKoreaFixtureGeneration(root,options);await acceptKoreaFixture(root,built);
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  return built;
}
