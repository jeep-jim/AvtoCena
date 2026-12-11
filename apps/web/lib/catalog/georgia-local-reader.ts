import {registerPreparedPricingContext} from './prepared-pricing-context';
import fs from 'node:fs/promises';
import {createReadStream,statSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openGeorgiaQueryIndex,openGeorgiaQuerySemantics} from '../../../../scripts/catalog-next/georgia-query-index.mjs';

const SHA=/^[a-f0-9]{64}$/,GENERATION=/^gen_georgia_[1-9]\d*_[1-9]\d*$/,ID=/^[a-f0-9]{24}$/;
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const digest=(value:unknown)=>hash(JSON.stringify(value));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const iso=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const need=(value:unknown,reason:string)=>{if(!value)throw new PreparedGeorgiaUnavailable(reason);};
const configured=()=>process.env.CATALOG_GEORGIA_LOCAL_ROOT||'';
export const georgiaLocalRuntimeConfigured=()=>Boolean(configured());
export class PreparedGeorgiaUnavailable extends Error {constructor(reason='unavailable'){super('georgia_local_'+reason);}}
const globalStore=globalThis as any;
const guards:WeakMap<object,()=>void>=globalStore[Symbol.for('avtocena.georgia.offer-guards.v1')] ||= new WeakMap();
const offerStates:WeakMap<object,State>=globalStore[Symbol.for('avtocena.georgia.offer-states.v1')] ||= new WeakMap();
const requestState:AsyncLocalStorage<State>=globalStore[Symbol.for('avtocena.georgia.request.v1')] ||= new AsyncLocalStorage<State>();
export const georgiaLocalOfferGuard=(offer:object)=>guards.get(offer);
const stateKey=Symbol.for('avtocena.georgia.local-generation.v1');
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
  let accepted:any;try{accepted=JSON.parse(bytes.toString('utf8'));}catch{throw new PreparedGeorgiaUnavailable('accepted_json');}
  need(accepted?.version===1&&accepted.kind==='georgia-local-accepted-v1'&&accepted.market==='georgia'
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
const GEORGIA_SOURCE_IDS=['autopapa_georgia_open','myauto_georgia_list'];
const natural=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const exact=(value:any,keys:string[])=>value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&same(Object.keys(value).sort(),[...keys].sort());
const sourceIdentity=(value:any)=>exact(value,['runId','attempt','revision'])&&typeof value.runId==='string'&&/^[1-9]\d*$/.test(value.runId)
  &&typeof value.attempt==='string'&&/^[1-9]\d*$/.test(value.attempt)&&typeof value.revision==='string'&&/^[a-f0-9]{40}$/.test(value.revision);
/** A full fresh provider and a retained published provider are a separate
 * assembly contract. Retention is never promoted to a new complete capture. */
function validateCompositeGeorgiaSource(source:any,reconciliation:any){
  need(exact(source,['version','kind','market','sourceRoot','sourceIdentity','collection','sourceCollectionSha',
    'sourceStartedAt','sourceObservedAt','sourceFinishedAt','sourceCount','totalPageCount','assemblyComplete','captureComplete',
    'marketCoverageComplete','freshSourceIds','requiredSourceIds','providerReferences','providers','retainedBaseline',
    'paginationProof','publicationAuthority','withdrawalAuthority'])&&source.version===2
    &&source.kind==='georgia-provider-preserving-source-v2'&&source.market==='georgia'
    &&source.assemblyComplete===true&&source.captureComplete===false&&source.marketCoverageComplete===false
    &&source.publicationAuthority===false&&source.withdrawalAuthority===false
    &&same(source.requiredSourceIds,GEORGIA_SOURCE_IDS)&&same(source.freshSourceIds,[GEORGIA_SOURCE_IDS[0]])
    &&sourceIdentity(source.sourceIdentity)&&source.sourceRoot==='catalog/market-rebuild/v1/georgia/runs/'
      +source.sourceIdentity.runId+'/'+source.sourceIdentity.attempt+'/source/'
    &&exact(source.collection,['key','bytes','sha256'])&&source.collection.key===source.sourceRoot+'collection.json'
    &&natural(source.collection.bytes)&&source.collection.bytes>0&&SHA.test(source.collection.sha256)
    &&source.sourceCollectionSha===source.collection.sha256&&natural(source.sourceCount)
    &&Array.isArray(source.providers)&&source.providers.length===2
    &&Array.isArray(source.providerReferences)&&source.providerReferences.length===1,'composite_source');
  const [fresh,retained]=source.providers,reference=source.providerReferences[0],proof=fresh?.paginationProof;
  need(fresh?.sourceId===GEORGIA_SOURCE_IDS[0]&&fresh.status==='captured_complete'
    &&natural(fresh.sourceCount)&&natural(fresh.rawRows)&&natural(fresh.pageCount)&&fresh.pageCount>0
    &&proof?.version===1&&['autopapa-observed-next-chain-proof-v1','autopapa-observed-next-chain-proof-v2'].includes(proof.kind)
    &&SHA.test(proof.scopeSha256)&&proof.pageCount===fresh.pageCount&&proof.rawRows===fresh.rawRows
    &&proof.uniqueSourceIds===fresh.sourceCount&&natural(proof.duplicateRows)&&proof.rawRows===proof.uniqueSourceIds+proof.duplicateRows
    &&proof.firstPage===1&&proof.terminalPage===fresh.pageCount&&SHA.test(proof.terminalReceiptSha256)
    &&proof.fixedRequestScope===true&&proof.continuousObservedNext===true&&proof.terminalPagerProven===true
    &&proof.allCanonicalRowsAccountedFor===true&&proof.canonicalSelection==='latest_source_observation'
    &&proof.upstreamAtomicSnapshot===false,'composite_fresh_proof');
  if(proof.kind==='autopapa-observed-next-chain-proof-v2')need(natural(proof.requestCount)&&proof.requestCount>=fresh.pageCount
    &&natural(proof.highestAdvertisedPage)&&proof.highestAdvertisedPage>0&&proof.highestAdvertisedPage<=fresh.pageCount
    &&proof.terminalReachedAllAdvertisedPages===true,'composite_fresh_terminal');
  need(exact(reference,['sourceId','identity','sourceRoot','collectionSha256'])&&reference.sourceId===fresh.sourceId
    &&sourceIdentity(reference.identity)&&SHA.test(reference.collectionSha256)&&same(reference,fresh.providerReference),'composite_provider_reference');
  const base='catalog/market-rebuild/v1/georgia/runs/'+reference.identity.runId+'/'+reference.identity.attempt+'/source/';
  need(reference.sourceRoot===base+'providers/'+reference.sourceId+'/'
    &&reference.sourceRoot!==source.sourceRoot,'composite_provider_root');
  need(iso(fresh.sourceStartedAt)&&iso(fresh.sourceObservedAt)&&iso(fresh.sourceFinishedAt)
    &&fresh.sourceStartedAt<=fresh.sourceObservedAt&&fresh.sourceObservedAt<=fresh.sourceFinishedAt
    &&source.sourceStartedAt===fresh.sourceStartedAt&&source.sourceObservedAt===fresh.sourceObservedAt
    &&source.sourceFinishedAt===fresh.sourceFinishedAt&&source.totalPageCount===fresh.pageCount,'composite_chronology');
  const baseline=source.retainedBaseline;
  need(exact(baseline,['version','kind','sourceId','rowCount','snapshotUpdatedAt','sourceObservedAt','availability',
    'publishedManifestSha256','publishedMarketEntrySha256','retainedRowsSha256','objectInventorySha256','objectCount','verifiedAt',
    'upstreamComplete','storageReadbackVerified'])&&baseline.version===1&&baseline.kind==='georgia-retained-published-provider-v1'
    &&baseline.sourceId===GEORGIA_SOURCE_IDS[1]&&natural(baseline.rowCount)
    &&SHA.test(baseline.publishedManifestSha256)&&SHA.test(baseline.retainedRowsSha256)&&SHA.test(baseline.objectInventorySha256)
    &&natural(baseline.objectCount)&&baseline.objectCount>0&&iso(baseline.verifiedAt)
    &&baseline.upstreamComplete===false&&baseline.storageReadbackVerified===true,'composite_retained_baseline');
  if(baseline.availability==='published_provider_available')need(baseline.rowCount>0&&SHA.test(baseline.publishedMarketEntrySha256)
    &&iso(baseline.snapshotUpdatedAt)&&(baseline.sourceObservedAt===null||iso(baseline.sourceObservedAt)),'composite_retained_available');
  else if(baseline.availability==='published_provider_empty')need(baseline.rowCount===0&&SHA.test(baseline.publishedMarketEntrySha256)
    &&iso(baseline.snapshotUpdatedAt)&&baseline.sourceObservedAt===null,'composite_retained_empty');
  else need(baseline.availability==='published_georgia_absent'&&baseline.rowCount===0&&baseline.publishedMarketEntrySha256===null
    &&baseline.snapshotUpdatedAt===null&&baseline.sourceObservedAt===null,'composite_retained_absent');
  need((baseline.snapshotUpdatedAt===null||baseline.snapshotUpdatedAt<=baseline.verifiedAt)
    &&(baseline.sourceObservedAt===null||baseline.sourceObservedAt<=baseline.verifiedAt),'composite_retained_chronology');
  if(baseline.rowCount===0)need(baseline.retainedRowsSha256===hash('[]'),'composite_retained_empty_hash');
  need(exact(retained,['sourceId','status','sourceCount','rawRows','pageCount','paginationProof','sourceObservedAt','snapshotUpdatedAt','baselineSha256'])
    &&retained.sourceId===GEORGIA_SOURCE_IDS[1]&&retained.status==='retained_previous'&&retained.sourceCount===baseline.rowCount
    &&retained.rawRows===null&&retained.pageCount===null&&retained.paginationProof===null
    &&retained.sourceObservedAt===baseline.sourceObservedAt&&retained.snapshotUpdatedAt===baseline.snapshotUpdatedAt
    &&retained.baselineSha256===digest(baseline),'composite_retained_binding');
  need(source.sourceCount===fresh.sourceCount+retained.sourceCount
    &&exact(source.paginationProof,['version','kind','freshProviderProofSha256','retainedBaselineSha256','sourceCount'])
    &&source.paginationProof.version===2&&source.paginationProof.kind==='georgia-provider-preserving-proof-v2'
    &&source.paginationProof.freshProviderProofSha256===digest(proof)
    &&source.paginationProof.retainedBaselineSha256===retained.baselineSha256
    &&source.paginationProof.sourceCount===source.sourceCount
    &&reconciliation?.assemblyComplete===true&&reconciliation.captureComplete===false&&reconciliation.marketCoverageComplete===false
    &&reconciliation.retainedInputRows===retained.sourceCount
    &&reconciliation.sourceRawRows===fresh.rawRows,'composite_reconciliation');
  return {mode:'provider_preserving',marketCoverageComplete:false,freshSourceIds:[GEORGIA_SOURCE_IDS[0]],
    providers:[{sourceId:fresh.sourceId,status:fresh.status,sourceCount:fresh.sourceCount,sourceObservedAt:fresh.sourceObservedAt},
      {sourceId:retained.sourceId,status:retained.status,sourceCount:retained.sourceCount,
        sourceObservedAt:retained.sourceObservedAt,snapshotUpdatedAt:retained.snapshotUpdatedAt}]};
}
async function openGeneration(config:{root:string;directory:string;generationId:string;manifestSha256:string}){
  need(await fs.realpath(config.directory)===config.directory,'directory');
  const manifestFile=path.join(config.directory,'GENERATION.json'),stat=await fs.lstat(manifestFile);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=1024*1024,'manifest_type');
  const manifestIdentity=identity(manifestFile),bytes=await fs.readFile(manifestFile);
  need(hash(bytes)===config.manifestSha256&&same(manifestIdentity,identity(manifestFile)),'manifest_checksum');
  let manifest:any;try{manifest=JSON.parse(bytes.toString('utf8'));}catch{throw new PreparedGeorgiaUnavailable('manifest_json');}
  const binding=manifest?.queryIndex?.binding,composite=manifest?.source?.version===2
    &&manifest.source.kind==='georgia-provider-preserving-source-v2';
  need(manifest?.version===1&&manifest.schemaVersion===1&&manifest.kind==='georgia-local-generation-v1'
    &&manifest.market==='georgia'&&manifest.vehicleMarket==='georgia'&&manifest.minimumYear===2015&&manifest.generationId===config.generationId
    &&manifest.cityLedgerCodec==='gzip-georgia-city-prices-v1'&&manifest.canonicalOrder==='runtime-display-source-balance-v1'
    &&manifest.source?.market==='georgia'&&(composite
      ?manifest.source.assemblyComplete===true&&manifest.source.captureComplete===false&&manifest.source.marketCoverageComplete===false
      :manifest.source.version===1&&manifest.source.captureComplete===true&&manifest.source.marketCoverageComplete===true)
    &&manifest.source.sourceCount===manifest.sourceRows&&manifest.source.sourceObservedAt===manifest.sourceObservedAt&&SHA.test(manifest.source.sourceCollectionSha)
    &&/^catalog\/market-rebuild\/v1\/georgia\/runs\/[1-9]\d*\/[1-9]\d*\/source\/$/.test(manifest.source.sourceRoot)
    &&binding?.market==='georgia'&&binding.minimumYear===2015&&binding.generationId===manifest.generationId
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
    ['reconciliation','RECONCILIATION.json'],['source','SOURCE.json']] as const){
    const filename=resolve(manifest.files[key],name);pins.set(filename,await checkedFile(filename,manifest.files[key]));
  }
  const semanticsReceipt=JSON.parse(await fs.readFile(path.join(config.directory,'FILTER_SEMANTICS.json'),'utf8'));
  const semantics=openGeorgiaQuerySemantics(semanticsReceipt,manifest.filterSemanticsSha256);
  need(same(semantics.cityKeys,manifest.cityKeys)&&same(manifest.cityKeys,manifest.queryIndex.cityKeys),'city_binding');
  const fx=JSON.parse(await fs.readFile(path.join(config.directory,'FX_RECEIPT.json'),'utf8'));
  need(fx?.receipt?.market==='georgia'&&digest(fx.receipt)===fx.receiptSha256&&fx.receiptSha256===manifest.pricingReceiptSha256
    &&fx.receipt.pricingAsOf===manifest.pricingAsOf,'fx_binding');
  const source=JSON.parse(await fs.readFile(path.join(config.directory,'SOURCE.json'),'utf8'));
  need(same(source,manifest.source),'source_binding');
  const sourceCoverage=composite?validateCompositeGeorgiaSource(source,manifest.reconciliation):null;
  if(!composite){
  need(source.version===1&&source.kind==='georgia-generation-source-v1'
    &&same(source.requiredSourceIds,['autopapa_georgia_open','myauto_georgia_list'])
    &&source.providers?.length===2&&source.providers.every((provider:any,index:number)=>provider.sourceId===source.requiredSourceIds[index]
      &&provider.status==='captured_complete'&&Number.isSafeInteger(provider.sourceCount)&&provider.sourceCount>=0)
    &&source.providers.reduce((sum:number,provider:any)=>sum+provider.sourceCount,0)===manifest.sourceRows,'source_binding');
  need(Array.isArray(source.providerReferences)&&source.providerReferences.length===2
    &&iso(source.sourceStartedAt)&&iso(source.sourceObservedAt)&&iso(source.sourceFinishedAt),'provider_references');
  const providerRoots=new Set([source.sourceRoot]);
  for(const [index,reference] of source.providerReferences.entries()){
    const owner=reference?.identity,provider=source.providers[index];
    need(reference.sourceId===source.requiredSourceIds[index]&&owner&&/^[1-9]\d*$/.test(owner.runId??'')
      &&/^[1-9]\d*$/.test(owner.attempt??'')&&/^[a-f0-9]{40}$/.test(owner.revision??'')
      &&SHA.test(reference.collectionSha256??'')&&same(reference,provider.providerReference),'provider_reference_binding');
    const base='catalog/market-rebuild/v1/georgia/runs/'+owner.runId+'/'+owner.attempt+'/source/';
    need([base,base+'providers/'+reference.sourceId+'/'].includes(reference.sourceRoot)&&!providerRoots.has(reference.sourceRoot),'provider_root');
    providerRoots.add(reference.sourceRoot);
    need(iso(provider.sourceStartedAt)&&iso(provider.sourceObservedAt)&&iso(provider.sourceFinishedAt)
      &&provider.sourceStartedAt<=provider.sourceObservedAt&&provider.sourceObservedAt<=provider.sourceFinishedAt
      &&Number.isSafeInteger(provider.pageCount)&&provider.pageCount>0,'provider_chronology');
  }
  need(source.sourceStartedAt===source.providers.map((row:any)=>row.sourceStartedAt).sort()[0]
    &&source.sourceObservedAt===source.providers.map((row:any)=>row.sourceObservedAt).sort().at(-1)
    &&source.sourceFinishedAt===source.providers.map((row:any)=>row.sourceFinishedAt).sort().at(-1)
    &&source.totalPageCount===source.providers.reduce((sum:number,row:any)=>sum+row.pageCount,0),'source_chronology');
  }
  const reconciliation=JSON.parse(await fs.readFile(path.join(config.directory,'RECONCILIATION.json'),'utf8'));
  need(same(reconciliation,manifest.reconciliation),'reconciliation');
  const assertCurrent=()=>{need(configured()===config.root,'configuration_changed');for(const [file,expected]of pins)need(same(identity(file),expected),'generation_changed');};
  const query=await openGeorgiaQueryIndex({filename:queryFile,manifest:manifest.queryIndex,assertAuthority:assertCurrent});pins.set(queryFile,identity(queryFile));
  const db=new DatabaseSync(detailFile,{readOnly:true,allowExtension:false});
  try{
    db.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
    need(db.prepare('PRAGMA quick_check').get()?.quick_check==='ok'
      &&Number(db.prepare('SELECT COUNT(*) n FROM offers').get()?.n)===manifest.sourceRows
      &&Number(db.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=1').get()?.n)===manifest.rows,'details_integrity');
    return {config,manifest,semantics,query,db,assertCurrent,fx,sourceCoverage,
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
export async function initializeLocalGeorgiaReader(expectedGeneration?:string|null):Promise<State|null>{
  if(!georgiaLocalRuntimeConfigured())return null;
  const pinned=requestState.getStore();if(pinned){need(!expectedGeneration||pinned.manifest.generationId===expectedGeneration,'cut_changed');pinned.assertCurrent();return pinned;}
  const {root,accepted}=await readAccepted().catch(error=>{if(error instanceof PreparedGeorgiaUnavailable)throw error;throw new PreparedGeorgiaUnavailable('accepted_unavailable');});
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
export async function withPinnedGeorgiaGeneration<T>(work:()=>Promise<T>,expectedGeneration?:string|null):Promise<T>{
  const state=await initializeLocalGeorgiaReader(expectedGeneration);return state?requestState.run(state,work):work();
}
export const listPinnedGeorgiaGenerations=()=>[...new Set([...registry().states.values()].map(ref=>ref.deref()?.manifest.generationId).filter(Boolean))] as string[];
export async function localGeorgiaGenerationId(){return (await initializeLocalGeorgiaReader())?.manifest.generationId??null;}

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
    else if(offer.deliveredCalculationPreview)offer.deliveredCalculationPreview={...offer.deliveredCalculationPreview,totalRub:rub,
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
      offer.preparedGeorgiaCalculation={version:1,generationId:state.manifest.generationId,path:selected.path,
        parameters:{...selected.parameters,...(cityKey?{deliveryCity:city}:{})},calculation};
    }else need(rub===null,'calculation_missing');
  }
  return {...offer,preparedGeorgiaSelection:{version:1,generationId:state.manifest.generationId,...(city?{city}:{})},
    preparedGeorgiaCityPrices:{version:1,generationId:state.manifest.generationId,baseRub:prices.baseRub,
      values:prices.values,quoteStatuses:prices.quoteStatuses}};
}
function mark<T extends object>(state:State,row:T):T{
  const proof=digest(row);guards.set(row,()=>{state.assertCurrent();need(digest(row)===proof,'offer_changed');});offerStates.set(row,state);registerPreparedPricingContext(row,state);return row;
}
function localFacets(state:State,params:any){const value=state.query.facets(params);return {...value,markets:['georgia'],models:value.models.map(({make,model}:any)=>({make,model}))};}
function compileRequest(state:State,params:Record<string,any>){
  const normalized={...params};
  // The filter form sends budget; APIs may already supply budgetTo. Preserve an
  // explicit canonical bound and validate the alias through the same path.
  if(normalized.budgetTo===undefined||normalized.budgetTo==='')normalized.budgetTo=normalized.budget;
  for(const field of ['budgetFrom','budgetTo','yearFrom','yearTo','mileageFrom','mileageTo','engineFrom','engineTo','powerFrom','powerTo','page','pageSize']){
    const value=normalized[field];
    if(typeof value==='string'&&value!==''){
      need(value.trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0,'numeric_query');
      normalized[field]=Number(value);
    }
  }
  return state.semantics.compileRequest(normalized);
}
export async function searchLocalGeorgia(params:Record<string,any>={},options:{marketPage?:boolean;countOnly?:boolean;includeFacets?:boolean;navigationFacets?:boolean;includeRates?:boolean;expectedGeneration?:string|null;clampPage?:boolean}={}){
  const expected=options.expectedGeneration||params.preparedCut,state=await initializeLocalGeorgiaReader(expected);if(!state)return null;
  const query=compileRequest(state,{...params,...(options.marketPage?{pageSize:24}:{}),clampPage:options.clampPage??true});
  const result=state.query.query({...query,countOnly:Boolean(options.countOnly)});
  const items=result.items.map((item:any)=>{
    need(item.projection?.market==='georgia'&&['autopapa_georgia_open','myauto_georgia_list'].includes(item.projection.sourceId)&&ID.test(item.id),'projection_identity');
    const offer=selectedOffer(state,item.projection,query.cityKey,params.city);
    need((query.cityKey?offer.preparedGeorgiaCityPrices.values[query.cityKey]:offer.preparedGeorgiaCityPrices.baseRub)===item.queryRub,'query_price');
    return mark(state,offer);
  });
  state.assertCurrent();
  return {...result,items,preparedGeorgia:{generationId:state.manifest.generationId,manifestSha256:state.config.manifestSha256,
    sourceObservedAt:state.manifest.sourceObservedAt,pricingAsOf:state.manifest.pricingAsOf,
    ...(state.sourceCoverage?{sourceCoverage:structuredClone(state.sourceCoverage)}:{})},
    ...(options.includeFacets||options.navigationFacets?{facets:localFacets(state,options.navigationFacets?{}:query)}:{}),
    ...(options.includeRates?{rates:state.rates.map(row=>({...row,history:[]})),ratesUpdatedAt:state.manifest.pricingAsOf}:{})};
}
export async function readLocalGeorgiaOffer(id:string,city?:string,expectedGeneration?:string){
  if(!ID.test(id))return null;
  const state=await initializeLocalGeorgiaReader(expectedGeneration);if(!state)return null;
  const request=state.semantics.compileRequest({city}),locator=state.query.get(id,request.cityKey);
  if(!locator)return {offer:null,assertCurrent:state.assertCurrent};
  need(locator.detailLocator?.version===1&&locator.detailLocator.file==='details.sqlite'&&locator.detailLocator.id===id,'locator');
  const saved=state.detail.get(id);
  need(saved?.admitted===1&&hash(String(saved.full_json))===saved.full_sha256&&saved.full_sha256===locator.detailLocator.sha256,'detail_checksum');
  const full=JSON.parse(String(saved!.full_json));
  need(full.id===id&&full.market==='georgia'&&['autopapa_georgia_open','myauto_georgia_list'].includes(full.sourceId)&&full.id===hash(full.sourceId+':'+full.sourceOfferId).slice(0,24)&&Number.isInteger(full.year)&&full.year>=state.manifest.minimumYear,'detail_identity');
  const offer=selectedOffer(state,full,request.cityKey,city,true);
  need((request.cityKey?offer.preparedGeorgiaCityPrices.values[request.cityKey]:offer.preparedGeorgiaCityPrices.baseRub)===locator.queryRub,'detail_price');
  state.assertCurrent();return {offer:mark(state,offer),assertCurrent:state.assertCurrent};
}
export async function localGeorgiaFacets(params:Record<string,any>={}){const state=await initializeLocalGeorgiaReader(params.preparedCut);return state?localFacets(state,compileRequest(state,params)):null;}
export async function localGeorgiaCounts(params:Record<string,any>={}){const state=await initializeLocalGeorgiaReader(params.preparedCut);return state?state.query.facets(compileRequest(state,params)):null;}
export async function localGeorgiaPublicRates(){const state=await initializeLocalGeorgiaReader();if(!state)return null;state.assertCurrent();return {rates:state.rates.map(row=>({...row,history:[]})),ratesUpdatedAt:state.manifest.pricingAsOf};}
const priceProof=(row:any)=>[row.id,row.market,row.totalRub,row.sellerPriceRub,row.catalogPricingMode,row.calculationSnapshot,
  row.savedCalculationPreview,row.japanDeliveredPreview,row.deliveredCalculationPreview,row.preparedGeorgiaSelection,row.preparedGeorgiaCityPrices,row.preparedGeorgiaCalculation];
export function carryGeorgiaOfferGuard<T extends object>(source:object,result:T):T{
  const guard=guards.get(source);if(!guard)return result;guard();
  need(same(priceProof(source),priceProof(result)),'carried_price_changed');
  const a=source as any,b=result as any;
  need(['updatedAt','firstSeenAt','sourceObservedAt'].every(key=>a[key]===b[key]),'carried_source_dates_changed');
  need(!b.sourceId||b.sourceId===a.sourceId,'carried_source_changed');
  need(!b.sourceOfferId||b.sourceOfferId===a.sourceOfferId,'carried_source_changed');return mark(offerStates.get(source)!,result);
}
/** Serialized flags are not authority. Rehydration always reloads the saved
 * admitted ID from its still-current/rollback generation before issuing proof. */
export async function rehydratePreparedGeorgiaOffer(serialized:any){
  need(ID.test(serialized?.id??'')&&serialized.preparedGeorgiaSelection?.version===1
    &&GENERATION.test(serialized.preparedGeorgiaSelection.generationId),'serialized_identity');
  const result=await readLocalGeorgiaOffer(serialized.id,serialized.preparedGeorgiaSelection.city,serialized.preparedGeorgiaSelection.generationId);
  need(result?.offer,'serialized_unavailable');return result!.offer;
}
export async function withGeorgiaOfferSnapshot<T>(offer:object,work:()=>Promise<T>):Promise<T>{
  const guard=guards.get(offer),state=offerStates.get(offer);need(guard&&state,'offer_not_verified');guard!();return requestState.run(state!,work);
}
export async function resetLocalGeorgiaReaderForTests(){const store=registry();await Promise.allSettled([...store.opening.values()]);
  for(const ref of store.states.values()){const state=ref.deref();if(state){store.finalizer.unregister(state);state.query.close();state.db.close();}}
  delete globalStore[stateKey];}
