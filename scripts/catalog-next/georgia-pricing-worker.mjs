import {georgiaDisplayVolume,clearDerivedPrices,georgiaManagementInput,georgiaScenarioAllowed,changedGeorgiaFacts,georgiaQuoteConflicts} from './georgia-pricing-input.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {openGeorgiaPricingContext,georgiaPricingLinkedInputs,GEORGIA_PRICING_RUNTIME_PATHS} from './georgia-pricing-context.mjs';
import {createGeorgiaPricingFileGuard} from './georgia-pricing-files.mjs';
import {createInterface} from 'node:readline';
import {once} from 'node:events';

const need=(value,code)=>{if(!value)throw Error('georgia_context_'+code);};
const sha=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const positive=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
const money=value=>positive(value)&&value<=Number.MAX_SAFE_INTEGER;
let networkAttempts=0,storageWrites=0,unsealedReads=0,phase='input';
globalThis.fetch=async()=>{networkAttempts++;throw Error('georgia_context_network_forbidden');};
const newResult=()=>({version:1,kind:'georgia-pricing-batch-v1',market:'georgia',pricingMarket:'georgia',completed:false});
function freezeClock(at){const NativeDate=globalThis.Date,instant=NativeDate.parse(at);
 globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};}
function calculationPatch(base,delivered){
 const patch={};for(const [key,value] of Object.entries(delivered))if(key!=='breakdown'&&!same(value,base[key]))patch[key]=value;
 if(!same(base.breakdown,delivered.breakdown)){
  const old=new Map(base.breakdown.map(row=>[row.id,row]));need(old.size===base.breakdown.length
   &&new Set(delivered.breakdown.map(row=>row.id)).size===delivered.breakdown.length,'city_ledger_identity');
  patch.breakdownPatch={replace:delivered.breakdown.filter(row=>!same(old.get(row.id),row)),order:delivered.breakdown.map(row=>row.id)};
 }return patch;
}


async function openWorker(input,{persistent=false}={}){
 need(input?.version===1&&process.cwd()===input.directory,'worker_input');phase='open';
 const files=persistent?await createGeorgiaPricingFileGuard({directory:input.directory,runtimeRoot:input.runtimeRoot,runtimePaths:GEORGIA_PRICING_RUNTIME_PATHS}):null;
 const {receipt}=await openGeorgiaPricingContext(input);
 const load=name=>import(pathToFileURL(path.join(input.runtimeRoot,name)).href);freezeClock(receipt.pricingAsOf);
 phase='data';const data=await load('apps/web/lib/data.ts');need(data.getDataRoot()===path.join(input.directory,'data'),'data_root');
 const storage=data.getJsonStorage(),readable=new Set([...receipt.files.map(row=>row.file),...receipt.absentPaths]);
 need(storage.driver==='local','storage_driver');
 for(const method of ['writeJson','putBinary','deleteJson','deleteBinary'])if(typeof storage[method]==='function')
  storage[method]=async()=>{storageWrites++;throw Error('georgia_context_write_forbidden');};
 const read=storage.readJsonWithMeta.bind(storage);storage.readJsonWithMeta=async(name,...args)=>{
  if(!readable.has(name)){unsealedReads++;throw Error('georgia_context_read_scope');}return read(name,...args);
 };
 const captured=async name=>JSON.parse(await fs.readFile(path.join(input.directory,'data',name),'utf8'));
 const sourceById=new Map();
 {const source=await captured('catalog/georgia/current.json');for(const row of source.items)sourceById.set(row.id,sha(JSON.stringify(row)));}
 phase='runtime';
 const rates=await load('apps/web/lib/catalog/rates.ts'),editorialRuntime=await load('apps/web/lib/catalog/editorial.ts'),
  business=await load('apps/web/lib/catalog/live-business-pricing.ts'),display=await load('apps/web/lib/catalog/display-identity.ts'),
  customs=await load('apps/web/lib/catalog/customs-pricing.ts'),customerParameters=await load('apps/web/lib/catalog/customer-parameters.ts'),
  savedRuntime=await load('apps/web/lib/catalog/saved-offer-calculation.ts'),savedPreviews=await load('apps/web/lib/catalog/saved-calculation-previews.ts'),
  savedOverlay=await load('apps/web/lib/catalog/saved-calculation-preview.ts'),management=await load('apps/web/lib/catalog/management-knowledge.ts'),
  precedent=await load('apps/web/lib/catalog/power30-precedent.ts'),city=await load('apps/web/lib/catalog/city-delivery.ts'),
  cardCity=await load('apps/web/lib/catalog/card-city-delivery.ts'),visiblePrice=await load('apps/web/lib/catalog/calculated-price.ts'),
  encyclopedia=await load('apps/web/lib/encyclopedia/calculation-index.ts'),specifications=await load('apps/web/lib/catalog/modification-matching.ts'),
  safePricing=await load('apps/web/lib/catalog/safe-public-pricing.ts'),engine=await load('packages/engine/src/calculation/calculateAvtocena.ts'),
  breakdown=await load('apps/web/lib/catalog/customer-price-breakdown.ts'),customsBreakdown=await load('apps/web/lib/catalog/customs-breakdown.ts');
 need(encyclopedia.readCalculationIndex()?.digest===receipt.encyclopediaDigest,'encyclopedia_digest');
 const editorial=await captured('catalog-editorial/current.json'),previewIndex=await captured('offer-calculation-previews/current.json'),
  managementIndex=await captured('knowledge/management-vehicle-parameters/v1/current.json');
 const fx=rates.importCatalogFxBatch(receipt.fxBatch,receipt.fxBatch.receiptSha256);
 const rateSupported=offer=>!offer.sourceCurrency||Object.hasOwn(receipt.fxBatch.receipt.rates,String(offer.sourceCurrency).trim().toUpperCase());
 function assertRate(rate){if(!rate)return;const expected=receipt.fxBatch.receipt.rates[rate.currency];
  need(expected&&['currency','cbrRate','nominal','effectiveRate','rateDate','rateSource'].every(key=>rate[key]===expected[key]),'unsealed_rate');}
 function assertCalculation(calculation){
  need(money(calculation?.totalRub),'calculation_total');need(Array.isArray(calculation.breakdown)
   &&calculation.breakdown.every(row=>typeof row.amountRub==='number'&&Number.isFinite(row.amountRub)),'calculation_breakdown');
  need(calculation.breakdown.reduce((sum,row)=>sum+row.amountRub,0)===calculation.totalRub,'calculation_balance');
  need(calculation.customs?.status==='ready','calculation_customs');assertRate(calculation.currencyRate);
 }
 async function calculate(offer,parameters){
  if(!positive(offer.sourcePrice))return {ok:false,missing:['source_price']};
  need(rateSupported(offer),'offer_currency_scope');const quoted=await customs.calculateOfferWithCustomerParametersDetailed(offer,parameters);
  if(quoted.ok)assertCalculation(quoted.calculation);return quoted;
 }
 function calculationFromFull(offer){
  const snapshot=offer.calculationSnapshot;need(snapshot&&Array.isArray(snapshot.breakdown),'active_business_snapshot');
  for(const field of ['currencyRate','customsCurrencyRate','eurRate'])assertRate(snapshot[field]);
  const value={customsValue:snapshot.customsValue,deliveryPricingBasis:cardCity.deliveryPricingBasis(snapshot),
   deliveryQuote:snapshot.deliveryQuote,totalRub:offer.totalRub,paymentPlan:snapshot.paymentPlan,currencyRate:snapshot.currencyRate,
   breakdown:breakdown.customerPriceBreakdown(customsBreakdown.expandCustomsBreakdown(snapshot.breakdown,snapshot.customs)),
   rateDate:snapshot.currencyRate?.rateDate,customs:snapshot.customs,warnings:[...(snapshot.warnings||[])]};
  assertCalculation(value);return value;
 }
 function activeBusinessCity(offer,destination){
  const snapshot=offer.calculationSnapshot,c=snapshot.customs;
  need(snapshot.marketConfig&&snapshot.sourcePriceAdjustment===undefined&&c?.status==='ready','active_business_city_scope');
  const sourceRub=snapshot.currencyRate?.sourcePriceRub||snapshot.sourcePriceRub||snapshot.customsValue?.vehiclePriceRub;
  const utilization=positive(c.utilizationFeeRub)?c.utilizationFeeRub:0,
   customsRub=positive(c.knownCustomsRub)?c.knownCustomsRub:Math.max(0,(positive(c.totalCustomsRub)?c.totalCustomsRub:0)-utilization);
  need(positive(sourceRub)&&customsRub+utilization>0,'active_business_city_inputs');
  const args={marketId:'georgia',marketConfig:snapshot.marketConfig,sourcePriceRub:sourceRub,customsRub,utilizationFeeRub:utilization};
  const base=engine.calculateAvtocenaFromBusinessConfig(args);need(base.totalRub===offer.totalRub,'active_business_base_replay');
  const quote=city.quoteCityDelivery(destination,'georgia'),replayed=engine.calculateAvtocenaFromBusinessConfig({...args,
   cityDeliveryRub:quote.status==='estimated'?quote.amountRub:0,deliveryCity:quote.city});
  return calculationFromFull({...offer,totalRub:replayed.totalRub,calculationSnapshot:{...snapshot,...replayed.snapshot,deliveryQuote:quote}});
 }

 const binding={...input};
 return {receipt,contextOpens:1,
  async batch(batchOffers){
   if(files)await files.assertUnchanged();
   const input={...binding,offers:batchOffers},result=newResult(),ids=new Set();
   need(Array.isArray(input.offers)&&(input.offers.length>0||receipt.counts.sourceOffers===0),'empty_batch_scope');
 for(const offer of input.offers){
  need(offer?.market==='georgia'&&['autopapa_georgia_open','myauto_georgia_list'].includes(offer.sourceId)
   &&offer.offerType==='fixed'&&typeof offer.sourceOfferId==='string'&&offer.sourceOfferId.length>0
   &&offer.id===sha(offer.sourceId+':'+offer.sourceOfferId).slice(0,24)&&!ids.has(offer.id),'offer_scope');
  need(sha(JSON.stringify(offer))===sourceById.get(offer.id),'offer_source_binding');ids.add(offer.id);
 }
 const offers=[],dispositions=[],calculations={},cityPrices={},enrichment={activeBusinessRows:0,savedScenarioRows:0,sellerPreviewRows:0,managementScenarioRows:0,unpricedRows:0};

 phase='calculate';
 await rates.withCatalogFxBatch(fx,()=>editorialRuntime.withCatalogEditorialSnapshot(editorial,async()=>{
  for(const code of Object.keys(receipt.fxBatch.receipt.rates))assertRate(await rates.convertToRub(1,code));
  const fresh=await display.applyEncyclopediaDisplayIdentityBatch(input.offers.map(row=>
   editorialRuntime.applyCatalogEditorial(clearDerivedPrices(row),editorial)));
  need(fresh.every(row=>!positive(row.sourcePrice)||rateSupported(row)),'offer_currency_scope');
  // The accepted verified-specification route prepares source-complete rows;
  // incomplete rows remain seller offers for the same saved/customer previews.
  const prepared=[],evidenceById=new Map();
  for(const row of fresh){
   const enriched=encyclopedia.applyEncyclopediaCalculation(row);
   evidenceById.set(row.id,enriched);
   if(rateSupported(enriched)&&positive(enriched.sourcePrice)&&specifications.specificationEvidenceComplete(enriched))
    prepared.push(await customs.calculateOfferWithVerifiedSpecifications({...enriched,catalogPricingMode:undefined,
     modificationSelection:undefined,recoveryQualification:undefined}));
   else prepared.push(enriched);
  }
  const mutable=prepared.filter(rateSupported),rated=await business.applyActiveBusinessPriceBatch(mutable,{readOnly:true,retainFullSnapshot:true});
  const byId=new Map(rated.map(row=>[row.id,row]));
  const identified=await display.applyEncyclopediaDisplayIdentityBatch(prepared.map(row=>byId.get(row.id)??safePricing.safePublicPricing(row)));
  const modelYears=[...fresh,...prepared,...identified,...input.offers].filter(row=>Number.isInteger(row.year))
   .map(row=>({key:management.managementModelKey(row.make,row.model),year:row.year}));
  for(const dependency of georgiaPricingLinkedInputs({offerIds:input.offers.map(row=>row.id),savedPreviewIndex:previewIndex,managementKnowledge:managementIndex,modelYears}))
   need(readable.has(dependency.file),'linked_input_missing');
  for(let index=0;index<identified.length;index++){
   const original=input.offers[index];let offer=identified[index],selected=null,selectedParameters=null,selectedOffer=offer,selectedPath=null,missing=[];
   const evidence=evidenceById.get(original.id),review={};
   const recordChanges=(stage,fields)=>{if(fields.length)review[stage]=fields;};
   recordChanges('editorial',changedGeorgiaFacts(original,fresh[index]));
   recordChanges('annual',changedGeorgiaFacts(fresh[index],evidence));
   recordChanges('preparation',changedGeorgiaFacts(evidence,prepared[index]));
   recordChanges('business',changedGeorgiaFacts(prepared[index],offer));
   const compatible=(stage,card,parameters,rate)=>{
    const fields=georgiaQuoteConflicts(original,identified[index],card,parameters,rate);
    if(parameters&&!georgiaScenarioAllowed(evidence,identified[index],parameters,rate))fields.push('scenarioEvidence');
    recordChanges(stage,fields);return fields.length===0;
   };
   if(visiblePrice.calculatedCatalogPrice(offer)>0){
    const businessQuote=calculationFromFull(offer);
    if(compatible('active_business',offer,undefined,businessQuote.currencyRate)){
     selected=businessQuote;selectedPath='active_business';
    }else{
     const rate=businessQuote.currencyRate;
     const seller=rate&&rate.currency===original.sourceCurrency&&rate.sourcePrice===original.sourcePrice
      ?Math.round(rate.effectiveRate*original.sourcePrice):undefined;
     offer={...clearDerivedPrices(offer),sellerPriceRub:seller,
      calculationSnapshot:seller?{currencyRate:rate,sourcePriceRub:seller,pricingConfidence:'unavailable'}:undefined};
     selectedOffer=offer;
    }
   }
   if(Object.hasOwn(previewIndex.entries,offer.id)&&positive(offer.sourcePrice)&&rateSupported(offer)){
    const record=await savedRuntime.getSavedOfferCalculation(offer,undefined,managementIndex),entry=record&&savedPreviews.savedPreviewEntry(record,offer);
    if(entry){
     const candidate={...offer,savedCalculationPreview:entry.preview};
     const parameters=customerParameters.validateCustomerParameters(record.draft);
     assertCalculation(record.calculation);
     const applied=savedOverlay.offerWithSavedPreview(candidate);
     if(compatible('saved_scenario',applied,entry.preview.parameters,entry.preview.currencyRate)
       &&compatible('saved_draft',applied,parameters,record.calculation.currencyRate)){
      offer=candidate;selected=record.calculation;selectedParameters=parameters;selectedPath='saved_scenario';
     }
    }
   }
   if(!selected&&offer.catalogPricingMode==='seller'){
    let parameters;try{parameters=customerParameters.validateCustomerParameters(precedent.offerPrecedentParameterDraft(offer));}
    catch{missing=['validated_seller_preview_parameters'];}
    if(parameters&&!compatible('seller_preview',offer,parameters)){parameters=null;missing=['seller_scenario_evidence'];}
    if(parameters){const quote=await calculate(offer,parameters);if(quote.ok){selected=quote.calculation;selectedParameters=parameters;selectedPath='seller_preview';
      offer={...offer,deliveredCalculationPreview:{totalRub:selected.totalRub,currencyRate:selected.currencyRate,
       deliveryPricingBasis:selected.deliveryPricingBasis,power30Precedent:selected.power30Precedent}};
     }else missing=quote.missing;}
   }
   const beforeLearning=offer;
   [offer]=await management.attachManagementKnowledge([offer]);const learned=offer.operational?.managementKnowledge;
   if(learned&&!compatible('knowledge',{...offer,...learned.parameters},learned.parameters)){
    offer=beforeLearning;
   }else if(learned&&!offer.savedCalculationPreview){
    const detail=georgiaManagementInput(original,offer);
    let parameters;try{parameters={...customerParameters.validateCustomerParameters(precedent.offerPrecedentParameterDraft(detail)),
     ...Object.fromEntries(Object.entries(detail.operational?.managementKnowledge?.parameters||{}).filter(([key])=>['drive','bodyType','transmission'].includes(key)))};}
    catch{missing=['validated_management_parameters'];}
    const compatibleKnowledge=!parameters||compatible('management_scenario',{...detail,...parameters},parameters);
    const quote=compatibleKnowledge&&parameters?await calculate(detail,parameters):null;
    if(!compatibleKnowledge){
     // Keep the previous independent selection, never retain conflicting
     // knowledge for a later default card calculation.
     offer=beforeLearning;missing=['management_scenario_evidence'];
    }else if(quote?.ok){selected=quote.calculation;selectedParameters=parameters;selectedOffer=detail;selectedPath='management_scenario';
     offer={...offer,savedCalculationPreview:{version:'management:'+learned.revision,managementLearned:true,totalRub:selected.totalRub,parameters,
      deliveryCity:'',currencyRate:selected.currencyRate,deliveryPricingBasis:selected.deliveryPricingBasis,
      utilizationPowerKw:selected.customs?.utilizationPowerKw,power30Precedent:selected.power30Precedent}};
    }else{offer=management.invalidateManagementPrice(offer);
     if(learned.correctedFields?.length){selected=null;selectedParameters=null;selectedPath=null;}
     if(quote&&!quote.ok)missing=quote.missing;
    }
   }
   need(offer.id===original.id&&offer.market==='georgia'&&offer.sourceId===original.sourceId&&offer.sourceOfferId===original.sourceOfferId
    &&offer.updatedAt===original.updatedAt,'calculation_identity');
   if(Object.keys(review).length)offer={...offer,operational:{...offer.operational,georgiaPricingReview:review}};
   const publicCard=savedOverlay.offerWithSavedPreview(offer);
   if(selected)need(compatible('effective',publicCard,selectedParameters??undefined,selected.currencyRate),'calculation_conflict');
   const prices={baseRub:visiblePrice.calculatedCatalogPrice(publicCard)||null,values:{},quoteStatuses:{},patches:{}};
   need(publicCard.id===original.id&&publicCard.market==='georgia'&&publicCard.sourceId===original.sourceId
    &&publicCard.sourceOfferId===original.sourceOfferId&&publicCard.updatedAt===original.updatedAt,'calculation_identity');
   need((prices.baseRub!==null)===(selected!==null),'selected_state');
   if(selected){need(prices.baseRub===selected.totalRub,'selected_price');calculations[offer.id]={path:selectedPath,parameters:selectedParameters,calculation:selected};
    enrichment[{active_business:'activeBusinessRows',saved_scenario:'savedScenarioRows',seller_preview:'sellerPreviewRows',management_scenario:'managementScenarioRows'}[selectedPath]]++;
   }else enrichment.unpricedRows++;
   for(const destination of [...city.DELIVERY_CITIES,'__unquoted__']){
    const next=cardCity.priceCardForCity(publicCard,destination),rub=visiblePrice.calculatedCatalogPrice(next.offer)||null;
    prices.values[destination]=rub;prices.quoteStatuses[destination]=next.quote.status;
    if(selected){const delivered=selectedPath==='active_business'?activeBusinessCity(selectedOffer,destination)
      :(await calculate(selectedOffer,{...selectedParameters,deliveryCity:destination})).calculation;
     need(delivered&&delivered.totalRub===rub,'city_parity');prices.patches[destination]=calculationPatch(selected,delivered);}
   }
   cityPrices[offer.id]=prices;
   const hidden=editorialRuntime.editorialHidden(publicCard,editorial),validYear=Number.isSafeInteger(publicCard.year)&&publicCard.year>0&&publicCard.year<=new Date(receipt.pricingAsOf).getUTCFullYear()+1;
   const reason=hidden?'editorial_hidden':publicCard.status!=='active'?'source_inactive':!validYear?'unknown_year':publicCard.year<2015?'before_2015':null;
   dispositions.push({id:offer.id,sourceId:offer.sourceId,sourceOfferId:offer.sourceOfferId,
    state:selected?'priced':positive(offer.sellerPriceRub)?'seller_only':'unpriced',admitted:reason===null,
    reason:reason??selectedPath??'needs_data',missing:selected?[]:[...new Set(missing.length?missing:['complete_calculation_inputs'])]});
   // The accepted saved scenario is a display overlay with explicit owner
   // provenance. Persist the same effective price/specs used by city ledgers;
   // otherwise an earlier automatic total can override the manager's total in
   // calculatedCatalogPrice and disagree with filters/cards. Source evidence
   // remains unchanged in the separately sealed normalized snapshot.
   const sourceEngineLitres=georgiaDisplayVolume(original,publicCard);
   offers.push(sourceEngineLitres?{...publicCard,sourceEngineLitres}:publicCard);
  }
 }));
 need(networkAttempts===0&&storageWrites===0&&unsealedReads===0,'unexpected_io');phase='reopen';
 if(files)await files.assertUnchanged();else await openGeorgiaPricingContext(input);
 Object.assign(result,{completed:true,contextReceiptSha256:input.expectedReceiptSha256,runtimeSha:receipt.runtimeSha,
  sourceCollectionSha:receipt.sourceBinding.sourceCollectionSha,sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf,
  calculationPath:receipt.calculationPath,ratesMode:receipt.ratesMode,networkAttempts,storageWrites,unsealedReads,enrichment,
  deliveryTariffVersion:city.DELIVERY_TARIFF_VERSION,deliveryCities:[...city.DELIVERY_CITIES],
  deliveryQuoteStatuses:Object.fromEntries([...city.DELIVERY_CITIES,'__unquoted__'].map(destination=>[destination,city.quoteCityDelivery(destination,'georgia').status])),
  offers,dispositions,calculations,cityPrices});
   return result;
  },
  async finish(){
   need(files,'session_scope');await files.assertUnchanged();await openGeorgiaPricingContext(binding);await files.assertUnchanged();
   return {closed:true,contextReceiptSha256:binding.expectedReceiptSha256,contextOpens:2,networkAttempts,storageWrites,unsealedReads};
  }
 };
}

const safeError=error=>/^georgia_context_[a-z_]{1,64}$/.test(error?.message??'')?error.message:'georgia_context_worker_'+phase;
async function emit(value){if(!process.stdout.write(JSON.stringify(value)+'\n'))await once(process.stdout,'drain');}
async function session(){
 let worker=null,nextId=1,finished=false;
 const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
 for await(const line of lines){
  let command;
  try{
   command=JSON.parse(line);need(command?.id===nextId++&&command.version===1,'session_protocol');
   let result;
   if(command.method==='init'){need(worker===null,'session_protocol');worker=await openWorker(command.input,{persistent:true});
    result={ready:true,contextReceiptSha256:command.input.expectedReceiptSha256,contextOpens:worker.contextOpens};
   }else if(command.method==='batch'){need(worker!==null,'session_protocol');result=await worker.batch(command.offers);
   }else{need(command.method==='finish'&&worker!==null,'session_protocol');result=await worker.finish();finished=true;}
   await emit({id:command.id,ok:true,result});if(finished)break;
  }catch(error){await emit({id:command?.id??null,ok:false,error:safeError(error),networkAttempts,storageWrites,unsealedReads});process.exitCode=1;break;}
 }
 lines.close();process.stdin.destroy();if(!finished)process.exitCode=1;
}
if(process.argv.length===3&&process.argv[2]==='--session'){
 need(process.env.JSON_STORAGE_DRIVER==='local'&&!process.env.AVTOCENA_RELEASE_SHA,'worker_scope');await session();
}else{
 const result=newResult();
 try{
  need(process.argv.length===2&&process.env.JSON_STORAGE_DRIVER==='local'&&!process.env.AVTOCENA_RELEASE_SHA,'worker_scope');
  const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);const input=JSON.parse(Buffer.concat(chunks));
  const worker=await openWorker(input);Object.assign(result,await worker.batch(input.offers));
 }catch(error){Object.assign(result,{errorCode:safeError(error),networkAttempts,storageWrites,unsealedReads});process.exitCode=1;}
 await emit(result);
}
