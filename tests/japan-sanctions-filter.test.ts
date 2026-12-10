import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {japanSanctionsDescription} from '../apps/web/lib/catalog/japan-sanctions-display';
import {readFilteredAjesPage} from '../apps/web/lib/catalog/ajes-filtered-page';
import {selectionQuery} from '../apps/web/lib/dealers/selection-share';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {assessJapanExportRestriction} from '../apps/web/lib/catalog/japan-export-restriction';
import {ajesCountForSelection,ajesVisibleCount} from '../apps/web/lib/catalog/ajes-count-display';

const offers = [
  {id:'small-petrol',market:'japan',engineCc:1500,fuel:'petrol',drive:'awd',powerHp:120},
  {id:'large-petrol',market:'japan',engineCc:2000,fuel:'petrol',drive:'awd',powerHp:150},
  {id:'hybrid',market:'japan',engineCc:660,fuel:'hybrid',drive:'awd'},
  {id:'electric',market:'japan',fuel:'electric',drive:'awd'},
  {id:'ajes-stats-unknown',market:'japan',drive:'awd'},
  {id:'commercial',market:'japan',engineCc:2800,fuel:'diesel',vehicleCategory:'N1',drive:'awd',powerHp:150},
  {id:'reviewed-hybrid',market:'japan',engineCc:660,fuel:'hybrid',japanExportRestriction:{status:'needs_review',reason:'hybrid',ruleVersion:'jp-2023-08-09',ruleUrl:'https://www.meti.go.jp/'},drive:'fwd'},
];

test('hide sanctions removes exactly the existing badges without changing the classification or saved data',()=>{
  const before=JSON.stringify(offers),filter=ajesResultFilter({market:'japan',hideSanctioned:'1'});
  assert.equal(filter.active,true);assert.equal(filter.hideSanctioned,true);
  for(const offer of offers)assert.equal(filter.matches(offer),!japanSanctionsDescription({...safePublicPricing(offer),japanExportRestriction:assessJapanExportRestriction(offer as any)}),offer.id);
  assert.deepEqual(offers.filter(filter.matches).map(row=>row.id),['small-petrol','ajes-stats-unknown','commercial']);
  assert.equal(JSON.stringify(offers),before);
  const unrestricted=ajesResultFilter({market:'japan'});
  assert.equal(unrestricted.hideSanctioned,false);assert.deepEqual(offers.filter(unrestricted.matches),offers);
});

test('rejected raw specifications use the same safe display fields as public badges',()=>{
  const conflict={market:'japan',make:'Toyota',model:'Corolla',engineCc:2000,fuel:'petrol',operational:{semanticEvidence:{engineCc:{status:'conflict',rawValues:[1500,2000]}}}};
  assert.equal(safePublicPricing(conflict).engineCc,undefined);
  assert.ok(japanSanctionsDescription(conflict));
  assert.equal(japanSanctionsDescription({...safePublicPricing(conflict),japanExportRestriction:assessJapanExportRestriction(conflict as any)}),'');
  assert.equal(ajesResultFilter({market:'japan',hideSanctioned:'1'}).matches(conflict),true);
  assert.equal(conflict.engineCc,2000,'filtering must not overwrite source evidence');
});

test('a retained unfiltered source count never reappears after the sanctions checkbox is selected',()=>{
  const requested={market:'japan',hideSanctioned:'1'},observedAt=new Date().toISOString();
  for(const summary of [
    {total:600000,upperBound:true,stale:false,observedAt},
    {total:600000,upperBound:true,stale:true,observedAt},
    {total:600000,upperBound:false,stale:false,observedAt,selectionScope:'source-candidates' as const},
  ]){
    const current=ajesCountForSelection(summary,requested);
    assert.equal(current,null);assert.equal(ajesVisibleCount(current,24).total,undefined);assert.equal(ajesVisibleCount(current,24).text,'');
  }
  const admitted={total:17,upperBound:false,stale:false,observedAt};
  assert.equal(ajesCountForSelection(admitted,requested),admitted);assert.equal(ajesVisibleCount(admitted,17).total,17);
  const ordinary={total:600000,upperBound:true,stale:false,observedAt};
  assert.equal(ajesCountForSelection(ordinary,{market:'japan'}),ordinary);
});

test('sanctions option combines with drive and power without changing other markets or Green',()=>{
  const filter=ajesResultFilter({market:'japan',hideSanctioned:'1',drive:'awd',powerTo:'160'});
  assert.deepEqual(offers.filter(filter.matches).map(row=>row.id),['small-petrol','ajes-stats-unknown','commercial']);
  for(const params of [{market:'china'},{market:'korea'},{market:'uae'},{market:'europe'},{market:'georgia'},{market:'japan',stock:'green'}]){
    const ordinary=ajesResultFilter({...params,hideSanctioned:'1'});
    assert.equal(ordinary.hideSanctioned,false);assert.deepEqual(offers.filter(ordinary.matches),offers);
  }
  for(const value of ['yes','true','2','1|0'])assert.throws(()=>ajesResultFilter({market:'japan',hideSanctioned:value}),/ajes_invalid_query/);
  assert.equal(ajesResultFilter({market:'japan',hideSanctioned:'0'}).hideSanctioned,false);
});

test('filtering source batches before pagination fills pages, retains every unmarked row and rejects another filter cursor',async()=>{
  const source=Array.from({length:96},(_,index)=>({...offers[index%offers.length],id:String(index)}));
  const filter=ajesResultFilter({market:'japan',hideSanctioned:'1'}),expected=source.filter(filter.matches);
  const calls:number[]=[];
  const options={pageSize:24,sourcePageSize:48,cursorKey:'japan|hideSanctioned=1',itemKey:(row:{id:string})=>row.id,
    read:async(page:number)=>{calls.push(page);const batch=source.slice((page-1)*48,page*48);return {items:batch.filter(filter.matches),received:batch.length};}};
  const first=await readFilteredAjesPage({...options,page:1});
  assert.equal(first.items.length,24);assert.equal(first.hasMore,true);
  const countBefore=calls.length;
  await assert.rejects(readFilteredAjesPage({...options,page:2,after:first.nextCursor,cursorKey:'japan|hideSanctioned='}),/ajes_invalid_query/);
  assert.equal(calls.length,countBefore);
  const second=await readFilteredAjesPage({...options,page:2,after:first.nextCursor});
  assert.deepEqual([...first.items,...second.items],expected);
  assert.equal(second.hasMore,false);assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,expected.length);
});

test('shared Japan selections retain the checkbox with city, drive and model and clear it outside Japan',()=>{
  const input=new URLSearchParams({market:'japan',hideSanctioned:'1',drive:'awd',city:'Новокузнецк',model:'YARIS|YARIS CROSS'});
  const restored=selectionQuery(input);
  for(const key of ['hideSanctioned','drive','city','model'])assert.equal(restored.get(key),input.get(key));
  for(const changes of [{market:'europe'},{stock:'green'}]){
    const other=new URLSearchParams(input);for(const [key,value]of Object.entries(changes))other.set(key,value);
    assert.equal(selectionQuery(other).has('hideSanctioned'),false);
  }
  input.set('hideSanctioned','false');assert.throws(()=>selectionQuery(input),/invalid_selection/);
  assert.equal(selectionQuery(input,false).has('hideSanctioned'),false);
});
