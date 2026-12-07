import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from '../../scripts/catalog-next/georgia-generation.mjs';
import {quoteCityDelivery,DELIVERY_CITIES,DELIVERY_TARIFF_VERSION} from '../../apps/web/lib/catalog/city-delivery.ts';
import {priceCardForCity} from '../../apps/web/lib/catalog/card-city-delivery.ts';
import {offerWithSavedPreview} from '../../apps/web/lib/catalog/saved-calculation-preview.ts';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price.ts';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const at='2026-12-05T00:00:00.000Z',runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66';
const sources=['autopapa_georgia_open','myauto_georgia_list'];
const cities=[...DELIVERY_CITIES];
export const georgiaFixtureId=(n)=>hash(sources[(n-1)%2]+':'+n).slice(0,24);
export function georgiaFixtureInputs(count=40,{complete=true,duplicates=2,fractionalRub=.4,mileageBySourceOfferId={}}={}){
  const items=Array.from({length:count},(_,index)=>{
    const n=index+1,sourceId=complete?sources[index%2]:sources[0],sourceOfferId=String(n);
    return {id:hash(sourceId+':'+sourceOfferId).slice(0,24),market:'georgia',sourceId,sourceOfferId,offerType:'fixed',status:'active',
      make:'Fixture',model:n%2?'Sedan':'Hatch',year:n===1?2014:n===2?null:n===3||n===4?2015:2015+n%12,
      powerHp:n===count?null:100+n,engineCc:n===count?null:1600,fuel:n===count?null:'petrol',mileageKm:Object.hasOwn(mileageBySourceOfferId,sourceOfferId)?mileageBySourceOfferId[sourceOfferId]:n*5000,sourcePrice:n%10?10000:null,sourceCurrency:'USD',
      bodyType:n%2?'sedan':'hatchback',transmission:n%3?'automatic':'manual',drive:n%2?'fwd':'awd',color:n%2?'white':'black',
      updatedAt:at,firstSeenAt:at,images:[],vin:'PRIVATE-VIN',frameNumber:'PRIVATE-FRAME',
      operational:{raw:{fixture:true}},totalRub:null,catalogPricingMode:'seller'};
  });
  const providers=sources.map((sourceId,index)=>{
    if(!complete&&index===1)return {sourceId,status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null};
    const n=items.filter(row=>row.sourceId===sourceId).length,repeat=n?duplicates:0;
    const paginationProof={version:1,kind:index?'myauto-synthetic-pagination-proof-v1':'autopapa-observed-next-chain-proof-v1',
      scopeSha256:String(index+1).repeat(64),pageCount:1,rawRows:n+repeat,uniqueSourceIds:n,duplicateRows:repeat,
      firstPage:1,terminalPage:1,terminalReceiptSha256:'e'.repeat(64),fixedRequestScope:true,continuousObservedNext:true,
      terminalPagerProven:true,allCanonicalRowsAccountedFor:true,canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
    return {sourceId,status:'captured_complete',sourceCount:n,pageCount:1,rawRows:n+repeat,paginationProof};
  });
  const providerReferences=complete?sources.map((sourceId,index)=>({sourceId,
    identity:{runId:String(21+index),attempt:'1',revision:'d'.repeat(40)},
    sourceRoot:'catalog/market-rebuild/v1/georgia/runs/'+(21+index)+'/1/source/',collectionSha256:String(index+3).repeat(64)})):undefined;
  if(complete)providers.forEach((provider,index)=>Object.assign(provider,{providerReference:providerReferences[index],
    sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at}));
  const source={identity:{runId:'31',attempt:'1',revision:'b'.repeat(40)},
    sourceRoot:'catalog/market-rebuild/v1/georgia/runs/31/1/source/',collection:{key:'collection.json',bytes:1000,sha256:'a'.repeat(64)},
    sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at,sourceCount:items.length,captureComplete:true,marketCoverageComplete:complete,
    ...(complete?{providerReferences}:{}),
    requiredSourceIds:sources,providers,paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:'c'.repeat(64),
      rawRows:providers.reduce((sum,p)=>sum+(p.rawRows??0),0),uniqueSourceIds:items.length,providers}};
  const snapshot={version:1,updatedAt:at,sourceCount:items.length,items};
  const semanticModels=[{make:'Fixture',model:'Sedan',aliases:[],makeAliases:[]},{make:'Fixture',model:'Hatch',aliases:[],makeAliases:[]}];
  const fxReceipt={version:1,market:'georgia',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
    rates:{USD:{currency:'USD',effectiveRate:90.1234,cbrRate:90.1234,nominal:1,rateDate:'2026-12-05',rateSource:'cbr'}}};
  const receipt={version:1,kind:'georgia-pricing-context-v1',market:'georgia',pricingMarket:'georgia',runtimeSha,
    sourceObservedAt:at,pricingAsOf:at,sourceBinding:{sourceCollectionSha:source.collection.sha256,sourceDescriptorSha256:digest(georgiaSourceDescriptor(source))},
    sourceSnapshotSha256:digest(snapshot),semanticModelsSha256:digest(semanticModels),counts:{sourceOffers:count},
    fxBatch:{receipt:fxReceipt,receiptSha256:digest(fxReceipt)}};
  const context={receipt,receiptSha256:digest(receipt)},offers=[],dispositions=[],cityPrices={},calculations={};
  for(const raw of items){
    const n=Number(raw.sourceOfferId),priced=n%5!==0,base=1000000+n*1000+fractionalRub;
    const currencyRate={currency:'USD',rateSource:'cbr',effectiveRate:90.1234,rateDate:at,sourcePrice:raw.sourcePrice,sourcePriceRub:raw.sourcePrice?901234:0};
    const row={...raw,calculationSnapshot:{currencyRate},sellerPriceRub:raw.sourcePrice?901234:undefined,calculationStatus:'needs_data'};
    const basis={subtotalRub:base,deliveryRub:0,percents:[]};
    if(priced){
      const parameters={year:raw.year||2020,powerHp:100,fuel:'petrol',engineCc:1600};
      if(n%4===0)row.savedCalculationPreview={version:'fixture-'+n,totalRub:base,currencyRate,parameters,deliveryCity:'',deliveryPricingBasis:basis};
      else if(n%3===0){row.totalRub=base;row.catalogPricingMode=undefined;row.calculationStatus='ready';row.calculationSnapshot={currencyRate,customs:{status:'ready'},priceIncludesAllCustoms:true,deliveryPricingBasis:basis};}
      else row.deliveredCalculationPreview={totalRub:base,currencyRate,deliveryPricingBasis:basis};
      calculations[row.id]={path:n%4===0?'saved_scenario':n%3===0?'active_business':'seller_preview',parameters:n%4!==0&&n%3===0?null:parameters,calculation:{totalRub:base,currencyRate,
        breakdown:[{id:'car',title:'Автомобиль',amountRub:base,amountType:'fixed'},{id:'rf-delivery',title:'Доставка по РФ',amountRub:0,amountType:'fixed'}],
        deliveryPricingBasis:basis,deliveryQuote:quoteCityDelivery('','georgia'),customs:{status:'ready'},warnings:[]}};
    }
    const prices={baseRub:priced?base:null,values:{},quoteStatuses:{},patches:{}};
    for(const city of [...cities,'__unquoted__']){
      const quote=quoteCityDelivery(city,'georgia');
      const rub=calculatedCatalogPrice(priceCardForCity(offerWithSavedPreview(row),city).offer)||null;
      prices.values[city]=rub;prices.quoteStatuses[city]=quote.status;
      if(priced)prices.patches[city]={totalRub:rub,deliveryQuote:quote,
        deliveryPricingBasis:{subtotalRub:base+quote.amountRub,deliveryRub:quote.amountRub,percents:[]},
        breakdownPatch:{replace:[{id:'rf-delivery',title:'Доставка по РФ',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};
    }
    const admitted=Number.isInteger(raw.year)&&raw.year>=2015;
    offers.push(row);cityPrices[row.id]=prices;dispositions.push({id:row.id,sourceOfferId:row.sourceOfferId,
      state:priced?'priced':row.sellerPriceRub?'seller_only':'unpriced',admitted,
      reason:!Number.isInteger(raw.year)?'unknown_year':raw.year<2015?'before_2015':priced?'seller_preview':'needs_data',missing:priced?[]:['source_price']});
  }
  const preparedBatch={version:1,kind:'georgia-pricing-batch-v1',completed:true,market:'georgia',pricingMarket:'georgia',
    contextReceiptSha256:context.receiptSha256,sourceCollectionSha:source.collection.sha256,runtimeSha,
    sourceObservedAt:at,pricingAsOf:at,networkAttempts:0,storageWrites:0,unsealedReads:0,
    deliveryCities:cities,deliveryTariffVersion:DELIVERY_TARIFF_VERSION,
    deliveryQuoteStatuses:Object.fromEntries(cities.map(city=>[city,quoteCityDelivery(city,'georgia').status])),
    offers,dispositions,cityPrices,calculations};
  return {source,context,normalizedSnapshot:snapshot,semanticModels,preparedBatch};
}
export async function writeGeorgiaFixtureGeneration(t,{count=40,generationId='gen_georgia_32_1',root,complete=true,fractionalRub=.4,mileageBySourceOfferId={}}={}){
 const provided=Boolean(root);root ||= await fs.mkdtemp(path.join(os.tmpdir(),'georgia-generation-'));
 if(!provided)t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.mkdir(path.join(root,'generations'),{recursive:true});
 const args=georgiaFixtureInputs(count,{complete,fractionalRub,mileageBySourceOfferId}),outputDirectory=path.join(root,'generations',generationId);
 const built=await buildGeorgiaGeneration({...args,generationId,outputDirectory});
 return {...args,...built,root,outputDirectory};
}
export async function acceptGeorgiaFixture(root,current,rollback=null){
 const ref=value=>({generationId:value.manifest.generationId,manifestSha256:value.manifestSha256});
 const filename=path.join(root,'accepted.next.json');
 await fs.writeFile(filename,JSON.stringify({version:1,kind:'georgia-local-accepted-v1',market:'georgia',current:ref(current),rollback:rollback?ref(rollback):null}));
 await fs.rename(filename,path.join(root,'accepted.json'));
}
