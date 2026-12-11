import {registerPreparedPricingContext} from './prepared-pricing-context';
import fs from 'node:fs/promises';
import {createReadStream,statSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openGreenQueryIndex,openGreenQuerySemantics} from '../../../../scripts/catalog-next/green-query-index.mjs';

const SHA=/^[a-f0-9]{64}$/,GENERATION=/^gen_green_[1-9]\d*_[1-9]\d*$/,ID=/^green-\d+$/;
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const digest=(value:unknown)=>hash(JSON.stringify(value));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value:unknown,reason:string)=>{if(!value)throw new PreparedGreenUnavailable(reason);};
const configured=()=>process.env.CATALOG_GREEN_LOCAL_ROOT||'';
export const greenLocalRuntimeConfigured=()=>Boolean(configured());
export class PreparedGreenUnavailable extends Error {constructor(reason='unavailable'){super('green_local_'+reason);}}
const globalStore=globalThis as any;
const guards:WeakMap<object,()=>void>=globalStore[Symbol.for('avtocena.green.offer-guards.v1')] ||= new WeakMap();
const offerStates:WeakMap<object,State>=globalStore[Symbol.for('avtocena.green.offer-states.v1')] ||= new WeakMap();
const requestState:AsyncLocalStorage<State>=globalStore[Symbol.for('avtocena.green.request.v1')] ||= new AsyncLocalStorage<State>();
export const greenLocalOfferGuard=(offer:object)=>guards.get(offer);
const stateKey=Symbol.for('avtocena.green.local-generation.v1');
type Identity={ino:number;dev:number;size:number;mtimeMs:number;ctimeMs:number};
const identity=(filename:string):Identity=>{const s=statSync(filename);need(s.isFile(),'file_type');return {ino:s.ino,dev:s.dev,size:s.size,mtimeMs:s.mtimeMs,ctimeMs:s.ctimeMs};};
type Reference={generationId:string;manifestSha256:string};
const reference=(value:any):value is Reference=>value&&Object.keys(value).sort().join(',')==='generationId,manifestSha256'
  &&GENERATION.test(value.generationId)&&SHA.test(value.manifestSha256);
async function readAccepted(){
  const root=configured();need(path.isAbsolute(root)&&await fs.realpath(root)===root,'root');
  const filename=path.join(root,'accepted.json'),stat=await fs.lstat(filename);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=65536,'accepted_type');
  const bytes=await fs.readFile(filename);need(bytes.length<=65536,'accepted_size');
  let accepted:any;try{accepted=JSON.parse(bytes.toString('utf8'));}catch{throw new PreparedGreenUnavailable('accepted_json');}
  need(accepted?.version===1&&accepted.kind==='green-local-accepted-v1'&&accepted.market==='green'
    &&reference(accepted.current)&&(accepted.rollback===null||reference(accepted.rollback))
    &&(!accepted.rollback||accepted.rollback.generationId!==accepted.current.generationId),'accepted');
  return {root,accepted:accepted as {current:Reference;rollback:Reference|null}};
}
async function checkedFile(filename:string,expected:any){
  const stat=await fs.lstat(filename);need(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1,'file_type');
  const before=identity(filename),sum=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(filename)){sum.update(chunk);bytes+=chunk.length;}
  need(expected&&bytes===expected.bytes&&sum.digest('hex')===expected.sha256&&same(before,identity(filename)),'file_checksum');
  return before;
}
async function openGeneration(config:{root:string;directory:string;generationId:string;manifestSha256:string}){
  need(await fs.realpath(config.directory)===config.directory,'directory');
  const manifestFile=path.join(config.directory,'GENERATION.json'),stat=await fs.lstat(manifestFile);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=1024*1024,'manifest_type');
  const manifestIdentity=identity(manifestFile),bytes=await fs.readFile(manifestFile);
  need(hash(bytes)===config.manifestSha256&&same(manifestIdentity,identity(manifestFile)),'manifest_checksum');
  let manifest:any;try{manifest=JSON.parse(bytes.toString('utf8'));}catch{throw new PreparedGreenUnavailable('manifest_json');}
  const binding=manifest?.queryIndex?.binding;
  need(manifest?.version===1&&manifest.schemaVersion===1&&manifest.kind==='green-local-generation-v1'
    &&manifest.market==='green'&&manifest.vehicleMarket==='japan'&&manifest.minimumYear===null&&manifest.generationId===config.generationId
    &&manifest.cityLedgerCodec==='gzip-green-city-prices-v1'&&manifest.canonicalOrder==='year-desc-id-v1'
    &&manifest.source?.market==='green'&&SHA.test(manifest.source.sourceCollectionSha)
    &&/^catalog\/market-rebuild\/v1\/green\/runs\/[1-9]\d*\/[1-9]\d*\/source\/$/.test(manifest.source.sourceRoot)
    &&binding?.market==='green'&&binding.generationId===manifest.generationId
    &&binding.sourceCollectionSha===manifest.source.sourceCollectionSha&&binding.contextReceiptSha256===manifest.contextReceiptSha256
    &&binding.pricingReceiptSha256===manifest.pricingReceiptSha256&&binding.filterSemanticsSha256===manifest.filterSemanticsSha256
    &&binding.pricingRuntimeSha===manifest.pricingRuntimeSha&&binding.sourceObservedAt===manifest.sourceObservedAt
    &&binding.pricingAsOf===manifest.pricingAsOf&&manifest.rows===manifest.queryIndex.rows
    &&manifest.reconciliation?.allInputRowsAccountedFor===true&&manifest.reconciliation.sourceRows===manifest.sourceRows
    &&manifest.reconciliation.admittedRows===manifest.rows
    &&manifest.reconciliation.admittedRows+manifest.reconciliation.excludedRows===manifest.sourceRows,'manifest');
  const pins=new Map<string,Identity>([[manifestFile,manifestIdentity]]);
  const resolve=(descriptor:any,name:string)=>{need(descriptor?.name===name&&SHA.test(descriptor.sha256)&&Number.isSafeInteger(descriptor.bytes)&&descriptor.bytes>=0,'descriptor');return path.join(config.directory,name);};
  const detailFile=resolve(manifest.files?.details,'details.sqlite'),queryFile=resolve(manifest.queryIndex.file,'query.sqlite');
  need(same(manifest.files?.query,manifest.queryIndex.file),'query_descriptor');
  for(const [key,name] of [['details','details.sqlite'],['semantics','FILTER_SEMANTICS.json'],['fx','FX_RECEIPT.json'],
    ['reconciliation','RECONCILIATION.json']] as const){
    const filename=resolve(manifest.files[key],name);pins.set(filename,await checkedFile(filename,manifest.files[key]));
  }
  const semanticsReceipt=JSON.parse(await fs.readFile(path.join(config.directory,'FILTER_SEMANTICS.json'),'utf8'));
  const semantics=openGreenQuerySemantics(semanticsReceipt,manifest.filterSemanticsSha256);
  need(same(semantics.cityKeys,manifest.cityKeys)&&same(manifest.cityKeys,manifest.queryIndex.cityKeys),'city_binding');
  const fx=JSON.parse(await fs.readFile(path.join(config.directory,'FX_RECEIPT.json'),'utf8'));
  need(fx?.receipt?.market==='japan'&&digest(fx.receipt)===fx.receiptSha256&&fx.receiptSha256===manifest.pricingReceiptSha256
    &&fx.receipt.pricingAsOf===manifest.pricingAsOf,'fx_binding');
  const reconciliation=JSON.parse(await fs.readFile(path.join(config.directory,'RECONCILIATION.json'),'utf8'));
  need(same(reconciliation,manifest.reconciliation),'reconciliation');
  const assertCurrent=()=>{need(configured()===config.root,'configuration_changed');for(const [file,expected]of pins)need(same(identity(file),expected),'generation_changed');};
  const query=await openGreenQueryIndex({filename:queryFile,manifest:manifest.queryIndex,assertAuthority:assertCurrent});pins.set(queryFile,identity(queryFile));
  const db=new DatabaseSync(detailFile,{readOnly:true,allowExtension:false});
  try{
    db.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
    need(db.prepare('PRAGMA quick_check').get()?.quick_check==='ok'
      &&Number(db.prepare('SELECT COUNT(*) n FROM offers').get()?.n)===manifest.sourceRows
      &&Number(db.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=1').get()?.n)===manifest.rows,'details_integrity');
    return {config,manifest,semantics,query,db,assertCurrent,fx,
      detail:db.prepare('SELECT full_json,full_sha256,admitted FROM offers WHERE id=?'),
      calculation:db.prepare('SELECT json,sha256 FROM calculations WHERE id=?'),
      cities:db.prepare('SELECT prices_gzip,sha256 FROM city_ledgers WHERE id=?'),
      rates:Object.values(fx.receipt.rates as Record<string,any>).map(row=>({currency:row.currency,effectiveRate:row.effectiveRate,rateDate:row.rateDate,history:[]}))};
  }catch(error){db.close();query.close();throw error;}
}
type State=Awaited<ReturnType<typeof openGeneration>>;
type Registry={states:Map<string,WeakRef<State>>;retained:Map<string,State>;opening:Map<string,Promise<State>>;finalizer:FinalizationRegistry<{query:any;db:DatabaseSync}>};
function registry():Registry{return globalStore[stateKey] ||= {states:new Map(),retained:new Map(),opening:new Map(),
  finalizer:new FinalizationRegistry((files:{query:any;db:DatabaseSync})=>{for(const db of [files.query,files.db])try{db.close();}catch{}})};}
export async function initializeLocalGreenReader(expectedGeneration?:string|null):Promise<State|null>{
  if(!greenLocalRuntimeConfigured())return null;
  const pinned=requestState.getStore();if(pinned){need(!expectedGeneration||pinned.manifest.generationId===expectedGeneration,'cut_changed');pinned.assertCurrent();return pinned;}
  const {root,accepted}=await readAccepted().catch(error=>{if(error instanceof PreparedGreenUnavailable)throw error;throw new PreparedGreenUnavailable('accepted_unavailable');});
  const selected=!expectedGeneration||accepted.current.generationId===expectedGeneration?accepted.current:
    accepted.rollback?.generationId===expectedGeneration?accepted.rollback:null;need(selected,'cut_changed');
  const config={root,directory:path.join(root,'generations',selected!.generationId),...selected!},key=JSON.stringify(config),store=registry();
  const retainedKeys=new Set([accepted.current,accepted.rollback].filter(Boolean).map(ref=>JSON.stringify({root,directory:path.join(root,'generations',ref!.generationId),...ref!})));
  for(const old of store.retained.keys())if(!retainedKeys.has(old))store.retained.delete(old);
  for(const [old,ref]of store.states)if(!ref.deref())store.states.delete(old);
  const current=store.states.get(key)?.deref();if(current){current.assertCurrent();store.retained.set(key,current);return current;}
  if(!store.opening.has(key))store.opening.set(key,openGeneration(config).then(state=>{store.states.set(key,new WeakRef(state));
    store.retained.set(key,state);store.finalizer.register(state,{query:state.query,db:state.db},state);return state;
  }).finally(()=>store.opening.delete(key)));
  return store.opening.get(key)!;
}
export async function withPinnedGreenGeneration<T>(work:()=>Promise<T>,expectedGeneration?:string|null):Promise<T>{
  const state=await initializeLocalGreenReader(expectedGeneration);return state?requestState.run(state,work):work();
}
export const listPinnedGreenGenerations=()=>[...new Set([...registry().states.values()].map(ref=>ref.deref()?.manifest.generationId).filter(Boolean))] as string[];
export async function localGreenGenerationId(){return (await initializeLocalGreenReader())?.manifest.generationId??null;}

function readCities(state:State,id:string){
  const saved=state.cities.get(id);need(saved&&saved.prices_gzip instanceof Uint8Array,'city_ledger');
  const json=gunzipSync(saved!.prices_gzip as Uint8Array,{maxOutputLength:64*1024*1024});need(hash(json)===saved!.sha256,'city_checksum');
  const value=JSON.parse(json.toString('utf8'));need(same(Object.keys(value.values),state.manifest.cityKeys),'city_coverage');
  state.assertCurrent();return value;
}
function applyCalculationPatch(base:any,patch:any){
  need(patch&&typeof patch==='object'&&!Array.isArray(patch),'calculation_patch');
  const {breakdownPatch,...fields}=patch;let breakdown=base.breakdown;
  if(breakdownPatch){const lines=new Map((breakdown||[]).map((row:any)=>[row.id,row]));
    need(Array.isArray(breakdownPatch.replace)&&Array.isArray(breakdownPatch.order)
      &&new Set(breakdownPatch.order).size===breakdownPatch.order.length,'line_patch');
    for(const row of breakdownPatch.replace){need(typeof row?.id==='string','line_identity');lines.set(row.id,row);}
    need(breakdownPatch.order.every((id:string)=>lines.has(id)),'line_order');breakdown=breakdownPatch.order.map((id:string)=>lines.get(id));}
  return {...base,...fields,breakdown};
}
function selectedOffer(state:State,base:any,cityKey?:string,requestedCity?:string,full=false){
  const prices=readCities(state,base.id),rub=cityKey?prices.values[cityKey]:prices.baseRub;
  need(rub===null||typeof rub==='number'&&Number.isFinite(rub)&&rub>0&&rub<=Number.MAX_SAFE_INTEGER,'city_price');
  const patch=cityKey?prices.patches[cityKey]:null;
  const city=String(requestedCity||'').trim().replace(/^г(?:\.\s*|\s+)/i,'').replace(/\s+/g,' ').slice(0,100);
  let offer={...base};
  if(cityKey&&rub!==null){
    if(offer.savedCalculationPreview)offer.savedCalculationPreview={...offer.savedCalculationPreview,totalRub:rub,deliveryCity:city,
      ...(patch?.deliveryPricingBasis?{deliveryPricingBasis:patch.deliveryPricingBasis}:{})};
    else if(offer.japanDeliveredPreview)offer.japanDeliveredPreview={...offer.japanDeliveredPreview,totalRub:rub,
      ...(patch?.deliveryPricingBasis?{deliveryPricingBasis:patch.deliveryPricingBasis}:{})};
    else if(offer.totalRub>0)offer.totalRub=rub;
    offer.deliveryCity=city;
  }
  if(full){
    const record=state.calculation.get(base.id);
    if(record){need(hash(String(record.json))===record.sha256,'calculation_checksum');const selected=JSON.parse(String(record.json));
      const calculation=cityKey?applyCalculationPatch(selected.calculation,patch):selected.calculation;
      need(calculation.totalRub===rub&&Array.isArray(calculation.breakdown)
        &&calculation.breakdown.reduce((sum:number,line:any)=>sum+line.amountRub,0)===rub,'calculation_total');
      if(cityKey==='__unquoted__'&&city){calculation.deliveryQuote={...calculation.deliveryQuote,city,status:'needs_quote'};
        calculation.warnings=calculation.warnings?.map((value:string)=>value.replaceAll('__unquoted__',city));}
      offer.preparedGreenCalculation={version:1,generationId:state.manifest.generationId,path:selected.path,
        parameters:{...selected.parameters,...(cityKey?{deliveryCity:city}:{})},calculation};
    }else need(rub===null,'calculation_missing');
  }
  return {...offer,preparedGreenSelection:{version:1,generationId:state.manifest.generationId,...(city?{city}:{})},
    preparedGreenCityPrices:{version:1,generationId:state.manifest.generationId,baseRub:prices.baseRub,
      values:prices.values,quoteStatuses:prices.quoteStatuses}};
}
function mark<T extends object>(state:State,row:T):T{
  const proof=digest(row);guards.set(row,()=>{state.assertCurrent();need(digest(row)===proof,'offer_changed');});offerStates.set(row,state);registerPreparedPricingContext(row,state);return row;
}
function localFacets(state:State,params:any){const value=state.query.facets(params);return {...value,markets:['japan'],models:value.models.map(({make,model}:any)=>({make,model}))};}
export async function searchLocalGreen(params:Record<string,any>={},options:{countOnly?:boolean;includeFacets?:boolean;navigationFacets?:boolean;includeRates?:boolean;expectedGeneration?:string|null;clampPage?:boolean}={}){
  const expected=options.expectedGeneration||params.preparedCut,state=await initializeLocalGreenReader(expected);if(!state)return null;
  const query=state.semantics.compileRequest({...params,clampPage:options.clampPage??true});
  const result=state.query.query({...query,countOnly:Boolean(options.countOnly)});
  const items=result.items.map((item:any)=>{
    need(item.projection?.market==='japan'&&item.projection.sourceId==='akebono_green_japan_open'&&ID.test(item.id),'projection_identity');
    const offer=selectedOffer(state,item.projection,query.cityKey,params.city);
    need((query.cityKey?offer.preparedGreenCityPrices.values[query.cityKey]:offer.preparedGreenCityPrices.baseRub)===item.queryRub,'query_price');
    return mark(state,offer);
  });
  state.assertCurrent();
  return {...result,items,preparedGreen:{generationId:state.manifest.generationId,manifestSha256:state.config.manifestSha256,
    sourceObservedAt:state.manifest.sourceObservedAt,pricingAsOf:state.manifest.pricingAsOf},
    ...(options.includeFacets||options.navigationFacets?{facets:localFacets(state,options.navigationFacets?{}:query)}:{}),
    ...(options.includeRates?{rates:state.rates.map(row=>({...row,history:[]})),ratesUpdatedAt:state.manifest.pricingAsOf}:{})};
}
export async function readLocalGreenOffer(id:string,city?:string,expectedGeneration?:string){
  if(!ID.test(id))return null;
  const state=await initializeLocalGreenReader(expectedGeneration);if(!state)return null;
  const request=state.semantics.compileRequest({city}),locator=state.query.get(id,request.cityKey);
  if(!locator)return {offer:null,assertCurrent:state.assertCurrent};
  need(locator.detailLocator?.version===1&&locator.detailLocator.file==='details.sqlite'&&locator.detailLocator.id===id,'locator');
  const saved=state.detail.get(id);
  need(saved?.admitted===1&&hash(String(saved.full_json))===saved.full_sha256&&saved.full_sha256===locator.detailLocator.sha256,'detail_checksum');
  const full=JSON.parse(String(saved!.full_json));
  need(full.id===id&&full.market==='japan'&&full.sourceId==='akebono_green_japan_open'&&full.id==='green-'+full.sourceOfferId,'detail_identity');
  const offer=selectedOffer(state,full,request.cityKey,city,true);
  need((request.cityKey?offer.preparedGreenCityPrices.values[request.cityKey]:offer.preparedGreenCityPrices.baseRub)===locator.queryRub,'detail_price');
  state.assertCurrent();return {offer:mark(state,offer),assertCurrent:state.assertCurrent};
}
export async function localGreenFacets(params:Record<string,any>={}){const state=await initializeLocalGreenReader(params.preparedCut);return state?localFacets(state,state.semantics.compileRequest(params)):null;}
export async function localGreenCounts(params:Record<string,any>={}){const state=await initializeLocalGreenReader(params.preparedCut);return state?state.query.facets(state.semantics.compileRequest(params)):null;}
export async function localGreenPublicRates(){const state=await initializeLocalGreenReader();if(!state)return null;state.assertCurrent();return {rates:state.rates.map(row=>({...row,history:[]})),ratesUpdatedAt:state.manifest.pricingAsOf};}
const priceProof=(row:any)=>[row.id,row.market,row.totalRub,row.sellerPriceRub,row.catalogPricingMode,row.calculationSnapshot,
  row.savedCalculationPreview,row.japanDeliveredPreview,row.deliveredCalculationPreview,row.preparedGreenSelection,row.preparedGreenCityPrices,row.preparedGreenCalculation];
export function carryGreenOfferGuard<T extends object>(source:object,result:T):T{
  const guard=guards.get(source);if(!guard)return result;guard();
  need(same(priceProof(source),priceProof(result)),'carried_price_changed');
  const a=source as any,b=result as any;need(!b.sourceId||b.sourceId===a.sourceId,'carried_source_changed');
  need(!b.sourceOfferId||b.sourceOfferId===a.sourceOfferId,'carried_source_changed');return mark(offerStates.get(source)!,result);
}
/** Serialized flags are not authority. Rehydration always reloads the saved
 * admitted ID from its still-current/rollback generation before issuing proof. */
export async function rehydratePreparedGreenOffer(serialized:any){
  need(ID.test(serialized?.id??'')&&serialized.preparedGreenSelection?.version===1
    &&GENERATION.test(serialized.preparedGreenSelection.generationId),'serialized_identity');
  const result=await readLocalGreenOffer(serialized.id,serialized.preparedGreenSelection.city,serialized.preparedGreenSelection.generationId);
  need(result?.offer,'serialized_unavailable');return result!.offer;
}
export async function withGreenOfferSnapshot<T>(offer:object,work:()=>Promise<T>):Promise<T>{
  const guard=guards.get(offer),state=offerStates.get(offer);need(guard&&state,'offer_not_verified');guard!();return requestState.run(state!,work);
}
export async function resetLocalGreenReaderForTests(){const store=registry();await Promise.allSettled([...store.opening.values()]);
  for(const ref of store.states.values()){const state=ref.deref();if(state){store.finalizer.unregister(state);state.query.close();state.db.close();}}
  delete globalStore[stateKey];}
