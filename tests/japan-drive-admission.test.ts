import test from 'node:test';
import assert from 'node:assert/strict';
import {ajesLot} from '../apps/web/lib/catalog/ajes-query';
import {ajesOffer} from '../apps/web/lib/catalog/ajes-offer';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {findSavedAjesSearch} from '../apps/web/lib/catalog/ajes-saved-search';
import {enrichJapanDrive,resolveJapanDrive,JAPAN_DRIVE_TEXT_LIMIT} from '../apps/web/lib/catalog/japan-drive';
import {publicOffer} from '../apps/web/lib/catalog/storage';
import {withCatalogEditorialSnapshot} from '../apps/web/lib/catalog/editorial';
import {applyEncyclopediaCalculation,compileModelFacts,checksum,modelKey,type CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';
import {digest,validateBatch,planModelResearch} from '../scripts/encyclopedia/research-batch.mjs';

const at='2026-12-08T00:00:00.000Z';
const row={ID:'drive-admission-fixture',MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:2009,KUZOV:'RE4',GRADE:'2.4 X',STATUS:'Sold',FINISH:935000,AUCTION_TYPE:2,TIME:'P'};
const rate={currency:'JPY',cbrRate:60,nominal:100,effectiveRate:.6,rateDate:'2026-12-08',rateSource:'cbr',sourcePrice:935000,sourcePriceRub:561000} as const;
const editorial={revision:'fixture',entries:{}};
function annual(markets?:string[]):CalculationIndex{
 const fact=compileModelFacts({id:'fixture-model',make:'HONDA',model:'CR-V',revision:'fixture-revision',variants:[{
  id:'fixture-variant',year:2009,trim:'2.4 X',chassisCode:'RE4',status:'review',drive:'awd',engineCc:2354,
  researchEvidence:{batchId:'research-fixture',checkedIdentity:{make:'HONDA',model:'CR-V',year:2009,trim:'2.4 X'},fields:['drive','engineCc'],
   values:{drive:'awd',engineCc:2354},source:{type:'manufacturer',url:'https://example.invalid/fixture-spec',...(markets?{markets}:{})}},
 }]});
 const models={[modelKey('HONDA','CR-V')]:fact};
 return {version:1,digest:checksum(models),manifestDigest:'fixture',createdAt:at,models};
}

test('AJ admission and later generic enrichment cannot override an explicit 2WD exclusion',()=>{
 const lot=ajesLot({...row,PRIV:'2WD'},'stats',false)!;
 for(const scope of [undefined,['china'],['japan']]){
  const index=annual(scope),offer=applyAjesLotAdmission(lot,rate,at,{editorial,calculationIndex:index})!;
  assert.ok(offer);
  assert.equal(offer.drive,undefined);
  assert.equal(offer.engineCc,2354,'independently supported non-drive fields still enrich');
  assert.equal(ajesResultFilter({market:'japan',drive:'awd'}).matches(offer),false);
  const replay=applyEncyclopediaCalculation(offer,index);
  assert.equal(replay.drive,undefined,'later pricing/serialization enrichment cannot reintroduce AWD');
  assert.equal(replay.id,offer.id);
  assert.equal(replay.sourcePrice,935000);
 }
});

test('generic drive filling remains available for other markets and source/manual drive survives',()=>{
 const index=annual(['china']),raw=ajesOffer(ajesLot(row,'stats',false)!,rate,at);
 assert.equal(applyEncyclopediaCalculation({...raw,market:'korea'},index).drive,'awd');
 assert.equal(applyEncyclopediaCalculation({...raw,drive:'fwd'},index).drive,'fwd');
 const edited=applyAjesLotAdmission(ajesLot({...row,PRIV:'2WD'},'stats',false)!,rate,at,{
  calculationIndex:index,editorial:{revision:'manual-fixture',entries:{[raw.id]:{
   id:raw.id,market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:row.ID,status:'visible',specifications:{drive:'rwd'},
  } as any}},
 })!;
 assert.equal(edited.drive,'rwd');
 assert.equal(applyEncyclopediaCalculation(edited,index).drive,'rwd');
});

test('available detail description classifies admission and saved search without entering offer or client props',async()=>{
 const canary='JP_DESCRIPTION_PRIVACY_CANARY_20261208';
 const raw={...row,MODEL_NAME:'UNKNOWN FIXTURE MODEL',KUZOV:'UNKNOWN7',INFO:'Полный привод '+canary,GRADE:'Standard'};
 const lot=ajesLot(raw,'stats',true)!;
 const offer=applyAjesLotAdmission(lot,rate,at,{editorial,calculationIndex:null})!;
 assert.equal(offer.operational.sourceDescription,undefined);
 assert.equal(JSON.stringify(offer).includes(canary),false);
 assert.equal(offer.drive,'awd');
 assert.equal((offer.operational as any).driveEvidence.source,'source_text_explicit_drive');
 assert.equal(ajesResultFilter({market:'japan',drive:'awd'}).matches(offer),true);
 const saved={one:{observedAt:at,items:[lot]}};
 const recovered=findSavedAjesSearch({table:'stats',drive:'awd'},saved,Date.parse(at))!;
 assert.deepEqual(recovered.items.map(l=>l.id),[lot.id]);
 const savedOffer=applyAjesLotAdmission(recovered.items[0],rate,at,{editorial,calculationIndex:null})!;
 assert.equal(savedOffer.drive,'awd');assert.equal(JSON.stringify(savedOffer).includes(canary),false);
 await withCatalogEditorialSnapshot(editorial,async()=>{
  const items=[offer,savedOffer].map(publicOffer);
  for(const dto of items){assert.equal(dto.drive,'awd');assert.equal('operational' in dto,false);}
  assert.equal((await Response.json({ok:true,items}).text()).includes(canary),false);
  // Existing detail-page seller props can receive an admitted offer directly.
  const sellerProps={offer:{...offer,japanExportRestriction:items[0].japanExportRestriction}};
  assert.equal(JSON.stringify(sellerProps).includes(canary),false);
  assert.equal(sellerProps.offer.operational.sourceDescription,undefined);
 });
 assert.equal(lot.info,raw.INFO,'the private source cache remains unchanged');
 assert.equal(findSavedAjesSearch({table:'stats',drive:'fwd'},saved,Date.parse(at)),null);
 const conflicting=ajesLot({...raw,INFO:'2WD / 4WD'},'stats',true)!;
 assert.equal(applyAjesLotAdmission(conflicting,rate,at,{editorial,calculationIndex:null})!.drive,undefined);
 assert.equal(findSavedAjesSearch({table:'stats',drive:'awd'},{one:{observedAt:at,items:[conflicting]}},Date.parse(at)),null);
 const source=ajesLot({...raw,PRIV:'FF'},'stats',true)!;
 assert.equal(applyAjesLotAdmission(source,rate,at,{editorial,calculationIndex:null})!.drive,'fwd');
 assert.equal(ajesLot(raw,'stats',false)!.info,undefined,'LIST does not pretend it fetched a detail description');
});

test('ephemeral description shares text limits, conflicts, source priority and existing description parsing',()=>{
 const base={market:'japan',make:'Honda',model:'CR-V',year:2009,trim:'Standard',chassisCode:'RE4',drive:undefined as string|undefined};
 for(const sourceText of ['NOT AWD','AWD is not available','2WD / 4WD','4WD optional']){
  assert.equal(resolveJapanDrive(base,null,sourceText).blocked,true,sourceText);
  assert.equal(enrichJapanDrive(base,null,sourceText).drive,undefined,sourceText);
  assert.equal(enrichJapanDrive({...base,operational:{raw:{sourceDrive:'4WD'}}},null,sourceText).drive,'awd');
 }
 assert.equal(resolveJapanDrive(base,null,'x'.repeat(JAPAN_DRIVE_TEXT_LIMIT+1)).reason,'text_limit');
 assert.equal(resolveJapanDrive({...base,sourceDescription:'x'.repeat(3000)},null,'y'.repeat(2000)).reason,'text_limit');
 assert.equal(resolveJapanDrive({...base,trim:'FF'},null,'AWD').reason,'text_conflict');
 const unknown={...base,chassisCode:'UNKNOWN7'};
 for(const description of ['Полный привод','FWD','RWD']){
  const existing=enrichJapanDrive({...unknown,operational:{sourceDescription:description}});
  const ephemeral=enrichJapanDrive(unknown,null,description);
  assert.equal(ephemeral.drive,existing.drive);
  assert.equal((ephemeral as any).operational.sourceDescription,undefined);
 }
 for(const description of ['FF','FR'])assert.equal(enrichJapanDrive(unknown,null,description).drive,undefined);
 assert.equal(enrichJapanDrive({...unknown,trim:'drive'},null,'4W').drive,undefined,'separate fields do not invent marked evidence');
 assert.equal(enrichJapanDrive({...unknown,market:'korea'},null,'AWD').drive,undefined);
});

test('explicit Japan evidence scope survives reviewed research and compilation without URL or observation inference',()=>{
 const variant={id:'v1',year:2023,trim:'Fixture 1.5',chassisCode:'FIXTURE7',markets:['japan'],status:'observed'};
 const current={id:'a'.repeat(24),revision:'fixture-1',make:'Fixture',model:'Car',variants:[variant]};
 const entry={modelId:current.id,variantId:variant.id,make:current.make,model:current.model,year:variant.year,trim:variant.trim,
  expectedDigest:digest(variant),patch:{drive:'awd'},confirmedFields:['drive'],source:{type:'manufacturer',url:'https://example.invalid/spec.jp',
   checkedAt:'2026-12-08',statement:'Synthetic scoped drivetrain fixture.',markets:['japan']}};
 const batch=validateBatch({version:1,id:'research-scope-fixture',entries:[entry]});
 const reviewed=planModelResearch(current,[entry],batch).record;
 assert.deepEqual(compileModelFacts(reviewed)[0].sources.drive?.markets,['japan']);
 const withoutScope=structuredClone(reviewed);
 delete withoutScope.variants[0].researchEvidence.source.markets;
 assert.equal(compileModelFacts(withoutScope)[0].sources.drive?.markets,undefined);
 for(const markets of ['japan',[],['japan','japan'],['world'],[true],['japan','world']]){
  assert.throws(()=>validateBatch({...batch,entries:[{...entry,source:{...entry.source,markets}}]}),/invalid_source_markets/);
  const invalid=structuredClone(reviewed);
  invalid.variants[0].researchEvidence.source.markets=markets;
  assert.equal(compileModelFacts(invalid)[0].sources.drive?.markets,undefined);
 }
 assert.equal(annual(['china']).models[modelKey('HONDA','CR-V')][0].sources.drive?.markets?.includes('japan'),false);
});
