import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {isValidElement} from 'react';
import {getJsonStorage} from '../apps/web/lib/data';
import {readLocalGeorgiaOffer,georgiaLocalOfferGuard,resetLocalGeorgiaReaderForTests} from '../apps/web/lib/catalog/georgia-local-reader';
import {writeGeorgiaFixtureGeneration,acceptGeorgiaFixture,georgiaFixtureInputs,georgiaFixtureId} from './helpers/georgia-local-reader-fixture.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {offerCardPath} from '../apps/web/lib/catalog/offer-url';

const require=createRequire(import.meta.url);
const pageEntry='apps/web/app/(public)/cars/offer/[id]/page.tsx';
const layoutEntry='apps/web/app/(public)/cars/offer/[id]/layout.tsx';
const savedKey=(id:string)=>'offer-calculations/'+createHash('sha256').update(id).digest('hex')+'.json';
const editorialKey='catalog-editorial/current.json';
const knowledgeKey='knowledge/management-vehicle-parameters/v1/current.json';
const emptyEditorial={revision:'0',entries:{}};
const pageMocks={
 '@/lib/auth':'export const getCurrentUser=async()=>null,isCrmRole=()=>false;',
 '@/lib/dealers/resolve-browsing-context':'export const resolveDealerBrowsingContext=async()=>null,browsingContextFromShowcase=()=>null;',
 '@/lib/catalog/specification-translation-storage':'export const translatedSpecificationGroups=async groups=>groups;',
};
async function bundle(t:any,entry:string,{mocks={},expose=''}:{mocks?:Record<string,string>;expose?:string}={}){
 require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
 await fs.mkdir('artifacts',{recursive:true});const directory=await fs.mkdtemp(path.resolve('artifacts/georgia-structured-'));
 t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const outfile=path.join(directory,'module.cjs'),absolute=path.resolve(entry),data=path.resolve('apps/web/lib/data');
 const replacements:Record<string,string>={
  'next/link':`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`,
  'next/navigation':`export const useRouter=()=>({prefetch(){}}),usePathname=()=>'/cars/georgia',useSearchParams=()=>new URLSearchParams();export const permanentRedirect=value=>{throw Error('unexpected_redirect:'+value)},notFound=()=>{throw Error('unexpected_not_found')};`,
  ...mocks,
 };
 await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',jsx:'automatic',
  tsconfig:'apps/web/tsconfig.json',loader:{'.css':'empty'},logLevel:'silent',plugins:[{name:'georgia-structured-boundaries',setup(b){
   b.onResolve({filter:/.*/},args=>{
    if(replacements[args.path])return {path:args.path,namespace:'fixture'};
    // All bundled modules share the real data.ts singleton. readDataJson uses
    // readJsonWithMeta; mocking a different bundled singleton/readJson is insufficient.
    if(args.path==='@/lib/data'||path.resolve(args.resolveDir,args.path).replace(/\.ts$/,'')===data)return {path:data+'.ts',external:true};
   });
   b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:replacements[args.path],loader:'tsx',resolveDir:process.cwd()}));
   if(expose)b.onLoad({filter:/\.[tj]sx?$/},async args=>args.path===absolute?{contents:await fs.readFile(absolute,'utf8')+'\n'+expose,loader:'tsx',resolveDir:path.dirname(absolute)}:undefined);
  }}]});
 return require(outfile);
}
async function fixture(t:any,count=40,fractionalRub=0){
 const f=await writeGeorgiaFixtureGeneration(t,{count,fractionalRub});await acceptGeorgiaFixture(f.root,f);
 const old=process.env.CATALOG_GEORGIA_LOCAL_ROOT;process.env.CATALOG_GEORGIA_LOCAL_ROOT=f.root;
 t.after(async()=>{await resetLocalGeorgiaReaderForTests();if(old===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=old;});
 const reads:string[]=[],records=new Map<string,any>();let probe=false,network=0,writes=0;
 // A normal live leaf may read one bounded staff-knowledge snapshot after
 // checking its exact saved edit. FX, source objects and writes stay fenced.
 const savedKeys=new Set(Array.from({length:count},(_,index)=>savedKey(georgiaFixtureId(index+1))));
 t.mock.method(getJsonStorage(),'readJsonWithMeta',async(key:string)=>{
  reads.push(key);if(probe&&records.has(key))return {found:true,value:records.get(key)};
  if(!probe&&key===editorialKey)return {found:true,value:emptyEditorial};
  if(!probe&&key===knowledgeKey)return {found:true,value:{version:1,revision:'empty',models:{}}};
  if(!probe&&savedKeys.has(key))return {found:records.has(key),value:records.get(key)||null};
  throw Error('forbidden_mutable_read:'+key);
 });
 t.mock.method(getJsonStorage(),'writeJson',async()=>{writes++;throw Error('forbidden_storage_write');});
 t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('forbidden_network');});
 return {...f,records,reads,probe:(value:boolean)=>{probe=value;},knowledgeReads:()=>reads.filter(key=>key===knowledgeKey).length,counts:()=>({storage:reads.filter(key=>key!==editorialKey&&key!==knowledgeKey&&!savedKeys.has(key)).length,network,writes})};
}
function scripts(node:any):any[]{
 if(Array.isArray(node))return node.flatMap(scripts);
 if(!isValidElement(node))return [];
 const {type,props}=node as any;
 return [...(type==='script'&&props.type==='application/ld+json'?[JSON.parse(props.dangerouslySetInnerHTML.__html)]:[]),...scripts(props.children)];
}
async function leaf(page:any,offer:any,query:Record<string,string>={}){
 const url=new URL(offerCardPath(offer),'https://avtocena.com');
 return page.testOfferPageContent({params:Promise.resolve({id:offer.id,slug:url.pathname.split('/')[4]}),searchParams:Promise.resolve({...Object.fromEntries(url.searchParams),...query})});
}
function savedRecord(offer:any,identity:(offer:any)=>string){
 return {version:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',offerId:offer.id,identity:identity(offer),savedAt:'2026-12-05T00:00:00.000Z',savedBy:'fixture',
  draft:{year:'2027',engineCc:'1998',powerHp:'147',fuel:'petrol',deliveryCity:'Москва'},calculation:{totalRub:9876543}};
}

for(const fractionalRub of [0,0.4])test(`Georgia leaf restores saved inputs without repricing and retains the frozen quote when no edit exists (${fractionalRub})`,async t=>{
 const f=await fixture(t,40,fractionalRub);
 const layout=await bundle(t,layoutEntry,{expose:'export {getSavedOfferCalculation as testLegacySavedRead,savedOfferIdentity,matchingSavedCalculation} from "@/lib/catalog/saved-offer-calculation";'});
 const page=await bundle(t,pageEntry,{mocks:pageMocks,expose:'export {OfferPageContent as testOfferPageContent};'});
 const first=(await readLocalGeorgiaOffer(georgiaFixtureId(4),'Красноярск'))!.offer;
 const record=savedRecord(first,layout.savedOfferIdentity);f.records.set(savedKey(first.id),record);
 assert.equal(layout.matchingSavedCalculation(record,first),record,'the seeded record really matches the production identity predicate');
 // Negative control through the actual legacy getter: a found record proceeds
 // to current knowledge/pricing. The fence is reached, not an absent-object shortcut.
 f.probe(true);await assert.rejects(layout.testLegacySavedRead(first),/forbidden_mutable_read:knowledge\/management-vehicle-parameters/);
 assert.deepEqual(f.reads,[savedKey(first.id),'knowledge/management-vehicle-parameters/v1/current.json']);f.reads.length=0;f.probe(false);
 for(const city of ['Красноярск','Москва'])for(const id of [georgiaFixtureId(3),georgiaFixtureId(4),georgiaFixtureId(5),georgiaFixtureId(7),georgiaFixtureId(8),georgiaFixtureId(40)]){
  const offer=(await readLocalGeorgiaOffer(id,city,f.manifest.generationId))!.offer;
  const matching=savedRecord(offer,layout.savedOfferIdentity);f.records.set(savedKey(id),matching);assert.equal(layout.matchingSavedCalculation(matching,offer),matching);
  assert.deepEqual(scripts(await layout.default({params:Promise.resolve({id}),children:'content'})),[],'layout has no city/cut authority and emits no Georgia quote');
  const knowledgeBefore=f.knowledgeReads();
  const restored=await leaf(page,offer),savedLd=scripts(restored);
  assert.equal(f.knowledgeReads(),knowledgeBefore,'an own saved draft does not consult mutable model defaults');
  assert.equal(savedLd.length,1);assert.equal(savedLd[0].offers,undefined,'an old unbound saved quote is never presented as current');
  assert.equal(savedLd[0].vehicleModelDate,'2027');assert.equal(savedLd[0].vehicleEngine.engineDisplacement.value,1998);
  assert.equal((restored as any).props['data-offer-price-rub'],undefined);
  const findEditor=(node:any):any=>Array.isArray(node)?node.map(findEditor).find(Boolean):node?.props?.offerId===id&&Object.hasOwn(node.props,'savedCalculation')?node.props:node?.props?findEditor(node.props.children):undefined;
  const editor=findEditor(restored);assert.equal(editor.savedCalculation.version,matching.version);assert.equal(editor.savedCalculation.draft.powerHp,'147');assert.equal(editor.savedCalculation.draft.deliveryCity,city);assert.equal(editor.savedCalculation.calculation,null);assert.equal(editor.initialScenario,null);
  f.records.delete(savedKey(id));
  const content=await leaf(page,offer),ld=scripts(content);assert.equal(ld.length,1,'the actual leaf emits exactly one Car');
  assert.equal(f.knowledgeReads(),knowledgeBefore+1,'a normal leaf reads only one bounded current-knowledge snapshot');
  assert.equal(ld[0]['@type'],'Car');assert.equal(ld[0].url,'https://avtocena.com'+offerCardPath(offer));assert.equal(ld[0]['@id'],ld[0].url);
  const saved=offer.preparedGeorgiaCalculation;
  if(saved){
   assert.equal(ld[0].offers.price,Math.round(saved.calculation.totalRub));assert.equal(ld[0].offers.url,ld[0].url);
   assert.equal(ld[0].vehicleModelDate,String(saved.parameters?.year ?? offer.year));assert.equal(ld[0].vehicleEngine.engineDisplacement.value,Math.round(saved.parameters?.engineCc ?? offer.engineCc));
   assert.equal((content as any).props['data-offer-price-rub'],saved.calculation.totalRub,'visible and structured prices share the same frozen ledger');
  }else assert.equal(ld[0].offers,undefined,'seller-only/unpriced rows never turn seller or legacy price into a delivered quote');
  if(id===georgiaFixtureId(40)){assert.equal(ld[0].vehicleModelDate,String(offer.year));assert.equal(ld[0].fuelType,undefined);}
 }
 assert.deepEqual(f.counts(),{storage:0,network:0,writes:0});
});

test('Georgia leaf keeps a pinned rollback city while its unqualified layout reads the newer generation',async t=>{
 const f=await fixture(t,5),old=(await readLocalGeorgiaOffer(georgiaFixtureId(4),'Красноярск'))!.offer;
 const oldPrice=old.preparedGeorgiaCalculation.calculation.totalRub,args=georgiaFixtureInputs(5,{fractionalRub:0}),id=georgiaFixtureId(4),delta=25000;
 const row=args.preparedBatch.offers.find((value:any)=>value.id===id)!;row.savedCalculationPreview.totalRub+=delta;row.savedCalculationPreview.deliveryPricingBasis.subtotalRub+=delta;
 args.preparedBatch.calculations[id].calculation.totalRub+=delta;args.preparedBatch.calculations[id].calculation.breakdown[0].amountRub+=delta;
 const prices=args.preparedBatch.cityPrices[id];prices.baseRub+=delta;
 for(const city of Object.keys(prices.values)){prices.values[city]+=delta;prices.patches[city].totalRub+=delta;prices.patches[city].deliveryPricingBasis.subtotalRub+=delta;}
 const generationId='gen_georgia_20_1',next=await buildGeorgiaGeneration({...args,generationId,outputDirectory:path.join(f.root,'generations',generationId)});
 await acceptGeorgiaFixture(f.root,next,f);
 const current=(await readLocalGeorgiaOffer(id,'Красноярск'))!.offer;assert.equal(current.preparedGeorgiaCalculation.calculation.totalRub,oldPrice+delta);
 const layout=await bundle(t,layoutEntry),page=await bundle(t,pageEntry,{mocks:pageMocks,expose:'export {OfferPageContent as testOfferPageContent};'});
 assert.equal(scripts(await layout.default({params:Promise.resolve({id}),children:'content'})).length,0);
 const retained=scripts(await leaf(page,old))[0],fresh=scripts(await leaf(page,current))[0];
 assert.equal(retained.offers.price,oldPrice);assert.equal(new URL(retained.url).searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(new URL(retained.url).searchParams.get('city'),'Красноярск');
 assert.equal(fresh.offers.price,oldPrice+delta);assert.equal(new URL(fresh.url).searchParams.get('preparedCut'),generationId);
 assert.equal(f.knowledgeReads(),2,'one current-knowledge snapshot per old/new live leaf');
 assert.deepEqual(f.counts(),{storage:0,network:0,writes:0});
});

test('Georgia structured data rejects serialized, mutated and stale authority; a wrong cut never falls back',async t=>{
 const f=await fixture(t,5),helper=await bundle(t,'apps/web/lib/catalog/offer-structured-data.ts');
 const offer=(await readLocalGeorgiaOffer(georgiaFixtureId(4),'Москва'))!.offer;
 assert(helper.verifiedPreparedGeorgiaDetail({prepared:true,offer}));
 for(const clone of [JSON.parse(JSON.stringify(offer)),{...offer,id:georgiaFixtureId(404)},{...offer,market:'china'},{...offer,sourceId:'other'}]){
  assert.equal(georgiaLocalOfferGuard(clone),undefined);assert.throws(()=>helper.preparedGeorgiaStructuredData(clone),/georgia_local_structured_data_context/);
 }
 for(const mutate of [(row:any)=>row.preparedGeorgiaCalculation.calculation.totalRub=1,(row:any)=>row.preparedGeorgiaSelection.generationId='gen_georgia_99_1',(row:any)=>row.sourceOfferId='404']){
  const row=(await readLocalGeorgiaOffer(georgiaFixtureId(4),'Москва'))!.offer;mutate(row);assert.throws(()=>helper.preparedGeorgiaStructuredData(row),/georgia_local_offer_changed/);
 }
 const page=await bundle(t,pageEntry,{mocks:pageMocks,expose:'export {OfferPageContent as testOfferPageContent};'});
 const unavailable=await leaf(page,offer,{preparedCut:'gen_georgia_99_1'});assert.deepEqual(scripts(unavailable),[]);assert.equal((unavailable as any).props['data-offer-id'],undefined);
 const manifest=path.join(f.outputDirectory,'GENERATION.json'),stat=await fs.stat(manifest);await fs.utimes(manifest,stat.atime,new Date(stat.mtimeMs+1000));
 assert.throws(()=>helper.preparedGeorgiaStructuredData(offer),/georgia_local_generation_changed/);
 assert.deepEqual(f.counts(),{storage:0,network:0,writes:0});
});

test('Explicit Georgia calculation actions detach the real reader; anonymous edit keeps its prepared quote',async t=>{
 const f=await fixture(t,5),offer=(await readLocalGeorgiaOffer(georgiaFixtureId(4),'Москва'))!.offer;
 const state={user:null as any,calls:[] as any[]};(globalThis as any).__georgiaStructuredActions=state;t.after(()=>delete (globalThis as any).__georgiaStructuredActions);
 // Observe the real reader's authority, then fence explicit recalculation
 // before it can enter mutable knowledge, FX or source work.
 const detailModule=JSON.stringify(path.resolve('apps/web/lib/catalog/offer-page-data.ts'));
 const page=await bundle(t,pageEntry,{mocks:{...pageMocks,
  '@/lib/auth':`export const getCurrentUser=async()=>globalThis.__georgiaStructuredActions.user,isCrmRole=()=>false;`,
  '@/lib/catalog/offer-page-data':`export {getOfferForPage,getOfferDetailRecord} from ${detailModule};import {readOfferDetailForPage as actual} from ${detailModule};export async function readOfferDetailForPage(...args){const result=await actual(...args);globalThis.__georgiaStructuredActions.calls.push({allowPrepared:args[1],prepared:result.prepared===true,selection:!!result.offer?.preparedGeorgiaSelection});if(result.offer&&result.prepared!==true)throw Error('forbidden_detached_calculation');return result;}`,
 },expose:'export {OfferPageContent as testOfferPageContent};'});
 for(const query of [{calculation:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},{estimate:'explicit'},{modificationId:'selected'},{powerHp:'147'}]){
  f.reads.length=0;state.calls.length=0;
  await assert.rejects(leaf(page,offer,query),/forbidden_detached_calculation/);
  assert.equal(f.knowledgeReads(),0,'archived and explicit actions do not read mutable defaults before detaching');
  assert.deepEqual(state.calls,[{allowPrepared:false,prepared:false,selection:false}],'explicit calculation uses the actual detached reader without a frozen generation quote');
 }
 state.user={id:'owner',companyId:'dealer_topavto',role:'owner'};state.calls.length=0;f.reads.length=0;
 await assert.rejects(leaf(page,offer,{edit:'1'}),/forbidden_detached_calculation/);
 assert.deepEqual(state.calls,[{allowPrepared:false,prepared:false,selection:false}],'the authorized editor detaches from the frozen quote');
 for(const user of [null,{id:'foreign-owner',companyId:'other-dealer',role:'owner'},{id:'manager',companyId:'dealer_topavto',role:'manager'}]){
  state.user=user;state.calls.length=0;f.reads.length=0;
  const content=await leaf(page,offer,{edit:'1'});
  assert.deepEqual(state.calls,[{allowPrepared:true,prepared:true,selection:true}],'query text alone cannot grant catalog editing authority');
  assert.equal(scripts(content).length,1);assert.equal((content as any).props['data-offer-id'],offer.id);
  assert.equal(f.knowledgeReads(),1,'ordinary read uses one bounded knowledge snapshot');
  assert.deepEqual(f.counts(),{storage:0,network:0,writes:0});
 }
 assert.equal(f.counts().network,0);assert.equal(f.counts().writes,0);
});

test('Every prepared layout leaves city and saved edits to the leaf; legacy Georgia retains saved output',async t=>{
 const f=await fixture(t,5),base=(await readLocalGeorgiaOffer(georgiaFixtureId(4)))!.offer;
 const state={detail:null as any,reads:0};(globalThis as any).__georgiaStructuredLegacy=state;t.after(()=>delete (globalThis as any).__georgiaStructuredLegacy);
 const layout=await bundle(t,layoutEntry,{mocks:{
  '@/lib/catalog/offer-page-data':'export const readOfferDetailForPage=async()=>globalThis.__georgiaStructuredLegacy.detail;',
  '@/lib/catalog/saved-offer-calculation':'export const getSavedOfferEditForEditor=async()=>{globalThis.__georgiaStructuredLegacy.reads++;return {draft:{year:"2021"},calculation:{totalRub:7654321.4}};};',
 }});
 for(const [market,prepared]of [['china',true],['korea',true],['uae',true],['europe',false],['georgia',false],['japan',false]]as const){
  const row={...base,market,sourceId:market==='georgia'?base.sourceId:'fixture-'+market,id:market==='georgia'?base.id:'fixture-'+market,preparedGeorgiaSelection:undefined,preparedGeorgiaCalculation:undefined,preparedGeorgiaCityPrices:undefined};
  state.detail={offer:row,prepared,unavailable:false};const before=state.reads;
  const ld=scripts(await layout.default({params:Promise.resolve({id:row.id}),children:'content'}));
  if(prepared){assert.equal(state.reads,before);assert.deepEqual(ld,[]);continue;}
  assert.equal(state.reads,before+1);assert.equal(ld.length,1);
  assert.equal(ld[0].offers.price,7654321);assert.equal(ld[0].vehicleModelDate,'2021');assert.equal(ld[0].offers.priceCurrency,'RUB');
  assert.equal(new URL(ld[0].url).searchParams.has('preparedCut'),false);
 }
 assert.deepEqual(f.counts(),{storage:0,network:0,writes:0});
});


test('Explicit Georgia structured parameters preserve the source route while changing the selected scenario',async t=>{
 const f=await fixture(t,5),helper=await bundle(t,'apps/web/lib/catalog/offer-structured-data.ts');
 const source=(await readLocalGeorgiaOffer(georgiaFixtureId(4),'Москва'))!.offer,year=source.year;
 const original=helper.offerStructuredData(source),selected=helper.offerStructuredData(source,{totalRub:7654321.4,parameters:{year:'2027',engineCc:'1998',powerHp:'147',fuel:'petrol'}});
 assert.equal(selected.vehicleModelDate,'2027');assert.equal(selected.offers.price,7654321);assert.equal(selected.vehicleEngine.engineDisplacement.value,1998);
 assert.equal(selected.url,original.url);assert.equal(selected['@id'],original['@id']);assert.equal(selected.offers.url,original.url);assert.equal(source.year,year);
 assert.deepEqual(f.counts(),{storage:0,network:0,writes:0});
});
