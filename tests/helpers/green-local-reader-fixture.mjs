import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {buildGreenGeneration} from '../../scripts/catalog-next/green-generation.mjs';
import {DELIVERY_TARIFF_VERSION,quoteCityDelivery} from '../../apps/web/lib/catalog/city-delivery.ts';
import {priceCardForCity} from '../../apps/web/lib/catalog/card-city-delivery.ts';
import {offerWithSavedPreview} from '../../apps/web/lib/catalog/saved-calculation-preview.ts';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price.ts';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const at='2026-12-05T00:00:00.000Z',runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66';
const sourceRoot='catalog/market-rebuild/v1/green/runs/17/1/source/';
// A small explicit generation fixture. The mandatory accepted-runtime context
// check separately exercises its complete DELIVERY_CITIES export.
const DELIVERY_CITIES=['Владивосток','Уссурийск','Красноярск','Москва'];
export function greenFixtureInputs(count=72,{fractionalRub=0}={}){
  if(![0,0.4].includes(fractionalRub))throw Error('fixture_fraction');
  // Explicitly synthetic frozen adapter output. Calculation parity with the
  // actual accepted runtime is a separate mandatory Green context check.
  const source=Array.from({length:count},(_,index)=>{
    const n=index+1,make=['Toyota','Audi','BMW','Tesla'][index%4],model=['Auris','A4L','X5M','Model 3'][index%4];
    return {id:'green-'+n,sourceOfferId:String(n),sourceId:'akebono_green_japan_open',market:'japan',offerType:'fixed',status:'active',
      make,model,year:n%8===0?null:1998+n%28,mileageKm:n%7===0?0:n*2500,engineCc:[999,1498,3000,null][index%4],
      powerHp:n%9===0?undefined:[90,150,225,203][index%4],fuel:n%10===0?null:['petrol','diesel','hybrid','electric'][index%4],
      bodyType:['hatchback','sedan','suv','sedan'][index%4],transmission:n%2?'automatic':'manual',drive:n%3?'fwd':'awd',
      auctionGrade:['4.5','4,5','R','3'][index%4],color:['White','Белый','Black','Серебристый'][index%4],
      sourcePrice:n%10===0?null:1000000,sourceCurrency:'JPY',firstSeenAt:at,updatedAt:at,
      images:n%6===0?[]:[{id:'photo-'+n,url:'https://img.akebono.world/fixture-'+n+'.JPG'}],
      operational:{sourceSpecifications:{version:1,groups:[]},fixture:true,...(n%10===0?{fuelDefaultBlocked:true}:{})},totalRub:null,catalogPricingMode:'seller'};
  });
  const normalizedSnapshot={version:1,updatedAt:at,sourceCount:count,items:source};
  const fxReceipt={version:1,market:'japan',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
    rates:{JPY:{currency:'JPY',effectiveRate:.66,cbrRate:66,nominal:100,rateDate:'2026-12-05',rateSource:'cbr'}}};
  const receipt={version:1,kind:'green-pricing-context-v1',market:'green',pricingMarket:'japan',runtimeSha,
    sourceObservedAt:at,pricingAsOf:at,sourceBinding:{sourceCollectionSha:'a'.repeat(64)},sourceSnapshotSha256:digest(normalizedSnapshot),
    counts:{sourceOffers:count},fxBatch:{receipt:fxReceipt,receiptSha256:digest(fxReceipt)}};
  const context={receipt,receiptSha256:digest(receipt)},offers=[],dispositions=[],cityPrices={},calculations={};
  for(const raw of source){
    const n=Number(raw.sourceOfferId),priced=n%5!==0,base=1000000+n*1000+fractionalRub;
    const currencyRate={currency:'JPY',rateSource:'atb_akebono',effectiveRate:.567,rateDate:at,sourcePrice:raw.sourcePrice,sourcePriceRub:raw.sourcePrice?567000:0};
    const row={...raw,calculationSnapshot:{currencyRate},sellerPriceRub:raw.sourcePrice?567000:undefined,calculationStatus:'needs_data',images:[],cardImageUrl:''};
    const basis={subtotalRub:base,deliveryRub:0,percents:[]};
    if(priced){
      const parameters={year:raw.year||2020,powerHp:raw.powerHp||120,fuel:raw.fuel,engineCc:raw.engineCc||1600};
      if(n%4===0)row.savedCalculationPreview={version:'fixture-'+n,totalRub:base,currencyRate,parameters,deliveryCity:'',deliveryPricingBasis:basis};
      else row.japanDeliveredPreview={totalRub:base,currencyRate,deliveryPricingBasis:basis,estimated:true};
      calculations[row.id]={path:n%4===0?'saved_scenario':'japan_preview',parameters,calculation:{totalRub:base,currencyRate,
        breakdown:[{id:'car',title:'Автомобиль',amountRub:base,amountType:'fixed'},{id:'rf-delivery',title:'Доставка по РФ',amountRub:0,amountType:'fixed'}],
        deliveryPricingBasis:basis,deliveryQuote:quoteCityDelivery('','japan'),customs:{status:'ready'},warnings:[]}};
    }
    const prices={baseRub:priced?base:null,values:{},quoteStatuses:{},legacyBudgetValues:{},patches:{}};
    for(const city of [...DELIVERY_CITIES,'__unquoted__']){
      const quote=quoteCityDelivery(city,'japan');
      const rub=calculatedCatalogPrice(priceCardForCity(offerWithSavedPreview(row),city).offer)||null;
      prices.values[city]=rub;prices.quoteStatuses[city]=quote.status;prices.legacyBudgetValues[city]=rub;
      if(priced)prices.patches[city]={totalRub:rub,deliveryQuote:quote,
        deliveryPricingBasis:{subtotalRub:base+quote.amountRub,deliveryRub:quote.amountRub,percents:[]},
        breakdownPatch:{replace:[{id:'rf-delivery',title:'Доставка по РФ',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};
    }
    cityPrices[row.id]=prices;offers.push(row);dispositions.push({id:row.id,sourceOfferId:row.sourceOfferId,
      state:priced?'priced':row.sellerPriceRub?'seller_only':'unpriced',admitted:n%14!==0,
      reason:n%14===0?'editorial_hidden':priced?'japan_preview':'needs_data',missing:priced?[]:['power_hp']});
  }
  const preparedBatch={version:1,completed:true,kind:'green-pricing-batch-v1',market:'green',pricingMarket:'japan',
    contextReceiptSha256:context.receiptSha256,sourceCollectionSha:receipt.sourceBinding.sourceCollectionSha,
    runtimeSha,sourceObservedAt:at,pricingAsOf:at,networkAttempts:0,storageWrites:0,unsealedReads:0,
    deliveryCities:[...DELIVERY_CITIES],deliveryTariffVersion:DELIVERY_TARIFF_VERSION,offers,dispositions,cityPrices,calculations};
  return {context,normalizedSnapshot,sourceRoot,sourceIdentity:{runId:'17',attempt:'1',revision:'b'.repeat(40)},captureComplete:true,
    paginationProof:{version:1,kind:'green-declared-stock-pagination-proof-v1',scopeSha256:'d'.repeat(64),rawRows:count,
      pageSize:50,pageCount:Math.max(1,Math.ceil(count/50)),providerReportedCount:count,uniqueSourceIds:count,
      fixedRequestScope:true,stableTotalCount:true,exactPageCardinality:true,uniqueIds:true,
      terminalOffset:(Math.max(1,Math.ceil(count/50))-1)*50,terminalRows:count-(Math.max(1,Math.ceil(count/50))-1)*50,
      upstreamAtomicSnapshot:false},preparedBatch};
}
export async function writeGreenFixtureGeneration(t,{count=72,generationId='gen_green_19_1',root,fractionalRub=0}={}){
  root ||= await fs.mkdtemp(path.join(os.tmpdir(),'green-generation-'));
  if(!arguments[1]?.root)t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'generations'),{recursive:true});
  const args=greenFixtureInputs(count,{fractionalRub}),outputDirectory=path.join(root,'generations',generationId);
  const built=await buildGreenGeneration({...args,generationId,outputDirectory});
  return {...args,...built,root,outputDirectory};
}

export async function acceptGreenFixture(root,current,rollback=null){
 const ref=value=>({generationId:value.manifest.generationId,manifestSha256:value.manifestSha256});
 const file=path.join(root,'accepted.next.json');
 await fs.writeFile(file,JSON.stringify({version:1,kind:'green-local-accepted-v1',market:'green',current:ref(current),rollback:rollback?ref(rollback):null}));
 await fs.rename(file,path.join(root,'accepted.json'));
}
