import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync} from 'node:zlib';
import {buildEuropeQueryIndex} from '../../scripts/catalog-next/europe-query-index.mjs';
import {createEuropeQuerySemantics} from '../../scripts/catalog-next/europe-query-semantics.mjs';
import {DELIVERY_TARIFF_VERSION, quoteCityDelivery} from '../../apps/web/lib/catalog/city-delivery.ts';

export const observedAt = '2026-12-03T06:00:00.000Z';
export const pricingAsOf = '2026-12-03T07:00:00.000Z';
export const calculationVersion = 'b'.repeat(64);
export const hash = value => createHash('sha256').update(value).digest('hex');
export const jsonHash = value => hash(JSON.stringify(value));
export const scope = {platform:'mobilede', endpoint:'offers'};

// Also injectable into the controller's real generation builder. The producer
// owns source normalization; only this exact runtime owns filter/city semantics.
export function runtimeEuropeGenerationCallbacks() {
  return {createSemantics:createEuropeQuerySemantics,
    deliveryTariff:{version:DELIVERY_TARIFF_VERSION, quote:city=>quoteCityDelivery(city,'europe')}};
}

export function europeRow(lot, changes = {}) {
  lot = String(lot);
  const totalRub = 2_000_000 + Number(lot) % 1000 * 100;
  return {id:hash('mobile_de_open:' + lot).slice(0,24), market:'europe', sourceId:'mobile_de_open', sourceOfferId:lot,
    make:'Hyundai', model:'Avante', year:2010, mileageKm:42_000, status:'active', offerType:'fixed', priceMode:'fixed',
    sourcePrice:50_000, sourceCurrency:'EUR', engineCc:1591, powerHp:150, powerKw:150/1.35962,
    icePowerKw:150/1.35962, utilizationPowerKw:150/1.35962, powertrainKind:'combustion', fuel:'petrol',
    transmission:'automatic', drive:'fwd', bodyType:'sedan', color:'white',
    firstSeenAt:observedAt, updatedAt:observedAt, sourcePublishedAt:observedAt,
    totalRub, publicVisibleRub:totalRub, calculationStatus:'ready', cardProjectionVersion:3,
    publicSpecificationVerified:true, cardImageUrl:'https://img.classistatic.de/api/v1/mo-prod/images/fixture-car.jpg',
    images:[{id:'fixture',url:'https://img.classistatic.de/api/v1/mo-prod/images/fixture-car.jpg',size:0,mimeType:'image/jpeg'}],
    vin:'PRIVATE-VIN', frameNumber:'PRIVATE-FRAME',
    operational:{provider:'auto_api_mobilede',lastSeenAt:observedAt},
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
  const cityPatches = Object.fromEntries(cities.map(({key,city,status},index)=>{
    const amountRub = status === 'estimated' ? index * 7_000 : 0;
    const target = Number(full.totalRub)>0 ? full.totalRub + amountRub : null;
    const line = {id:'rf-delivery',title:'Доставка по РФ: '+city,amountRub,kind:'logistics',amountType:'fixed'};
    return [key,{offer:{totalRub:target,publicVisibleRub:target,deliveryCity:city},
      snapshot:{deliveryQuote:{city,status,amountRub},
        deliveryPricingBasis:{subtotalRub:target,deliveryRub:amountRub,percentTotal:0}},
      breakdownPatch:target===null?null:{replace:[line],order:['car','rf-delivery']}}];
  }));
  return {full,projection,cityPatches};
}

async function seal(filename) {
  const bytes = await fs.readFile(filename);
  await fs.chmod(filename,0o400);
  return {name:path.basename(filename),bytes:bytes.length,sha256:hash(bytes)};
}

export async function writeEuropeFixtureGeneration(root,{run='47000000001',attempt='1',offers=[europeRow('42196907')],prepareOffer=prepareFixtureOffer,models}={}) {
  const generationId = `gen_europe_${run}_${attempt}`;
  const directory = path.join(root,'generations',generationId);
  await fs.mkdir(directory,{recursive:true});
  const semantics = createEuropeQuerySemantics({pricingAsOf,modelPairs:offers,
    models:models??[{make:'Hyundai',model:'Avante',aliases:['Аванте'],makeAliases:[],popularityDecile:2},
      {make:'Kia',model:'K5',aliases:[],makeAliases:[],popularityDecile:2}]});
  const identity = {version:2,market:'europe',provider:'auto_api_mobilede',runId:run,attempt,producerSha:'a'.repeat(40),scope,scopeSha256:jsonHash(scope)};
  const sourceReceiptSha256 = jsonHash({identity,offers});
  const fxReceipt = {version:1,market:'europe',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf,observedAt:pricingAsOf,rates:{
    AED:{currency:'AED',effectiveRate:23,rateDate:'2026-12-03'},
    EUR:{currency:'EUR',effectiveRate:95,rateDate:'2026-12-03'},
    USD:{currency:'USD',effectiveRate:85,rateDate:'2026-12-03'},
    RUB:{currency:'RUB',effectiveRate:1,rateDate:'2026-12-03'}}};
  for(const rate of Object.values(fxReceipt.rates))Object.assign(rate,{cbrRate:rate.effectiveRate,nominal:1,rateSource:'cbr'});
  const pricingReceiptSha256 = jsonHash(fxReceipt);
  const binding = {version:1,market:'europe',generationId,sourceRunId:run,sourceAttempt:attempt,
    sourceReceiptSha256,sourceSha256:sourceReceiptSha256,sourceObservedAt:observedAt,pricingAsOf,
    pricingReceiptSha256,calculationVersion,encyclopediaSha256:'c'.repeat(64),editorialSha256:'d'.repeat(64),
    deliveryTariffSha256:'e'.repeat(64),filterSemanticsSha256:semantics.receiptSha256};
  const detailsFile = path.join(directory,'details.sqlite'), details = new DatabaseSync(detailsFile);
  details.exec('CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT,full_sha256 TEXT,projection_json TEXT,projection_sha256 TEXT); CREATE TABLE city_ledgers(id TEXT PRIMARY KEY,patches_gzip BLOB,patches_sha256 TEXT);');
  const put = details.prepare('INSERT INTO offers VALUES(?,?,?,?,?)'), putCity = details.prepare('INSERT INTO city_ledgers VALUES(?,?,?)');
  const rows = [];
  for (const [ordinal,input] of offers.entries()) {
    const {full,projection,cityPatches} = await prepareOffer(input,semantics.cities);
    const fullJson = JSON.stringify(full), projectionJson=JSON.stringify(projection), patchJson=JSON.stringify(cityPatches);
    put.run(full.id,fullJson,hash(fullJson),projectionJson,hash(projectionJson));
    putCity.run(full.id,gzipSync(patchJson),hash(patchJson));
    rows.push({projection,keys:semantics.buildRowKeys(projection),canonicalOrdinal:ordinal,
      detailLocator:{version:1,file:'details.sqlite',id:full.id,sha256:hash(fullJson)},
      frozenPrice:{totalRub:full.totalRub,ledgerSha256:full.totalRub===null?null:jsonHash(full.calculationSnapshot)},
      cityPrices:Object.fromEntries(semantics.cityKeys.map(key=>[key,{totalRub:cityPatches[key].offer.totalRub,ledgerSha256:cityPatches[key].offer.totalRub===null?null:jsonHash(cityPatches[key])}]))});
  }
  details.close();
  const queryIndex = await buildEuropeQueryIndex({filename:path.join(directory,'query.sqlite'),binding,rows,expectedRows:rows.length,cityKeys:semantics.cityKeys});
  await fs.writeFile(path.join(directory,'FILTER_SEMANTICS.json'),JSON.stringify(semantics.receipt));
  await fs.writeFile(path.join(directory,'FX_RECEIPT.json'),JSON.stringify({receipt:fxReceipt,receiptSha256:pricingReceiptSha256}));
  const files={details:await seal(detailsFile),semantics:await seal(path.join(directory,'FILTER_SEMANTICS.json')),fx:await seal(path.join(directory,'FX_RECEIPT.json'))};
  const manifest={version:1,schemaVersion:1,kind:'europe-local-generation-v1',market:'europe',minimumYear:null,generationId,
    sourceObservedAt:observedAt,pricingAsOf,calculationVersion,source:{identity,receiptSha256:sourceReceiptSha256},
    contextReceiptSha256:'f'.repeat(64),pricingReceiptSha256,filterSemanticsSha256:semantics.receiptSha256,
    queryIndex,files,cityKeys:semantics.cityKeys,cityLedgerCodec:'gzip-city-map-v1'};
  const raw=JSON.stringify(manifest);await fs.writeFile(path.join(directory,'GENERATION.json'),raw,{mode:0o400});
  return {root,directory,manifest,manifestSha256:hash(raw),reference:{generationId,manifestSha256:hash(raw)},offers,semantics};
}

export async function acceptEuropeFixture(root,current,rollback=null) {
  const filename=path.join(root,'accepted.next.json');
  await fs.writeFile(filename,JSON.stringify({version:1,kind:'europe-local-accepted-v1',market:'europe',current:current.reference||current,rollback:rollback?(rollback.reference||rollback):null}));
  await fs.rename(filename,path.join(root,'accepted.json'));
}

export async function europeFixture(t,options={}) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-local-reader-'));
  const built=await writeEuropeFixtureGeneration(root,options);await acceptEuropeFixture(root,built);
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  return built;
}
